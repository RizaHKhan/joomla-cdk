import { InstanceClass, InstanceSize, InstanceType, SubnetType, Vpc } from "aws-cdk-lib/aws-ec2";
import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib/core";
import { ApplicationLoadBalancedFargateService } from "aws-cdk-lib/aws-ecs-patterns";
import { Construct } from "constructs";
import { join } from "path";
import {
  Cluster,
  ContainerImage,
  CpuArchitecture,
  OperatingSystemFamily,
  Secret as EcsSecret,
} from "aws-cdk-lib/aws-ecs";
import { Platform } from "aws-cdk-lib/aws-ecr-assets";
import {
  Credentials,
  DatabaseInstance,
  DatabaseInstanceEngine,
  MysqlEngineVersion,
  StorageType,
} from "aws-cdk-lib/aws-rds";
import { FileSystem, PerformanceMode, ThroughputMode } from "aws-cdk-lib/aws-efs";

const DB_NAME = "joomla_db";
const DB_USER = "joomla";

/**
 * Minimal Joomla on Fargate:
 *   - VPC in 2 AZs (ALB and RDS subnet groups both require >= 2 AZs), no NAT gateways
 *       public   -> ALB + Fargate tasks (public IP so they can pull from ECR / Secrets Manager)
 *       isolated -> RDS (no route to or from the internet)
 *   - RDS MySQL 8.4, db.t4g.micro, single-AZ, 20 GB gp3, no backups, deleted with the stack
 *   - DB password generated into Secrets Manager and injected into the task
 *   - EFS mounted at /var/www/html: Joomla core is copied onto it on first start, custom
 *     extensions are overlaid on every start, and the admin panel can install/upgrade
 *     (files survive task restarts and deploys). Deleted with the stack.
 *   - ECS cluster, Fargate service (ARM64) behind an internet-facing ALB on :80
 */
export class AppStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const vpc = new Vpc(this, "Vpc", {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: "public", subnetType: SubnetType.PUBLIC, cidrMask: 24 },
        { name: "isolated", subnetType: SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    // Smallest / cheapest / easiest-to-delete settings. Not for data you care about.
    const rds = new DatabaseInstance(this, "Database", {
      vpc,
      vpcSubnets: { subnetType: SubnetType.PRIVATE_ISOLATED },
      engine: DatabaseInstanceEngine.mysql({ version: MysqlEngineVersion.VER_8_4_10 }),
      instanceType: InstanceType.of(InstanceClass.BURSTABLE4_GRAVITON, InstanceSize.MICRO),
      credentials: Credentials.fromGeneratedSecret(DB_USER),
      databaseName: DB_NAME,
      multiAz: false,
      allocatedStorage: 20, // minimum for gp3
      maxAllocatedStorage: 20, // no storage autoscaling
      storageType: StorageType.GP3,
      storageEncrypted: true, // free with the AWS-managed key
      publiclyAccessible: false,
      backupRetention: Duration.days(0), // no automated backups
      deleteAutomatedBackups: true,
      deletionProtection: false,
      removalPolicy: RemovalPolicy.DESTROY, // no final snapshot on `cdk destroy`
      enablePerformanceInsights: false,
      monitoringInterval: Duration.seconds(0), // no enhanced monitoring
    });

    // Persistent web root. Mount targets live in the isolated subnets next to RDS.
    const fileSystem = new FileSystem(this, "WebRoot", {
      vpc,
      vpcSubnets: { subnetType: SubnetType.PRIVATE_ISOLATED },
      encrypted: true,
      performanceMode: PerformanceMode.GENERAL_PURPOSE,
      throughputMode: ThroughputMode.ELASTIC,
      removalPolicy: RemovalPolicy.DESTROY, // deleted with the stack, like the DB
    });

    // Dedicated directory owned by www-data (uid/gid 33 in the joomla image). No posixUser,
    // so the entrypoint still runs as root and can copy/chown files as it expects.
    const accessPoint = fileSystem.addAccessPoint("JoomlaAccessPoint", {
      path: "/joomla",
      createAcl: { ownerUid: "33", ownerGid: "33", permissions: "755" },
    });

    const cluster = new Cluster(this, "PHPCluster", { vpc });

    const service = new ApplicationLoadBalancedFargateService(this, "PHPApplication", {
      cluster,
      cpu: 512,
      memoryLimitMiB: 1024,
      desiredCount: 1,
      enableExecuteCommand: true,
      minHealthyPercent: 100,
      circuitBreaker: { rollback: true },
      healthCheckGracePeriod: Duration.minutes(5), // first start copies Joomla onto EFS
      publicLoadBalancer: true,
      assignPublicIp: true,
      taskSubnets: { subnetType: SubnetType.PUBLIC },
      runtimePlatform: {
        cpuArchitecture: CpuArchitecture.ARM64,
        operatingSystemFamily: OperatingSystemFamily.LINUX,
      },
      taskImageOptions: {
        // app/ is the Joomla root; .dockerignore limits the build to custom extensions
        image: ContainerImage.fromAsset(join(__dirname, "../../app"), {
          platform: Platform.LINUX_ARM64,
        }),
        containerPort: 80,
        environment: {
          JOOMLA_DB_HOST: rds.dbInstanceEndpointAddress,
          JOOMLA_DB_USER: DB_USER,
          JOOMLA_DB_NAME: DB_NAME,
          JOOMLA_SYNC_CUSTOM: "1", // mirror custom extensions onto EFS on every start
        },
        secrets: {
          JOOMLA_DB_PASSWORD: EcsSecret.fromSecretsManager(rds.secret!, "password"),
        },
      },
    });

    service.taskDefinition.addVolume({
      name: "webroot",
      efsVolumeConfiguration: {
        fileSystemId: fileSystem.fileSystemId,
        transitEncryption: "ENABLED",
        authorizationConfig: { accessPointId: accessPoint.accessPointId, iam: "ENABLED" },
      },
    });
    service.taskDefinition.defaultContainer!.addMountPoints({
      sourceVolume: "webroot",
      containerPath: "/var/www/html",
      readOnly: false,
    });
    fileSystem.grant(
      service.taskDefinition.taskRole,
      "elasticfilesystem:ClientMount",
      "elasticfilesystem:ClientWrite",
      "elasticfilesystem:ClientRootAccess",
    );
    fileSystem.connections.allowDefaultPortFrom(service.service, "Joomla tasks (NFS)");

    // Only the Fargate tasks may reach MySQL (3306).
    rds.connections.allowDefaultPortFrom(service.service, "Joomla tasks");

    service.targetGroup.configureHealthCheck({ path: "/", healthyHttpCodes: "200-399" });

    new CfnOutput(this, "Url", { value: `http://${service.loadBalancer.loadBalancerDnsName}` });
    new CfnOutput(this, "DbEndpoint", { value: rds.dbInstanceEndpointAddress });
    new CfnOutput(this, "FileSystemId", { value: fileSystem.fileSystemId });
    new CfnOutput(this, "DbSecretArn", { value: rds.secret!.secretArn });
  }
}
