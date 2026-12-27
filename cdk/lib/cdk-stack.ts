import { SubnetType, Vpc } from "aws-cdk-lib/aws-ec2";
import { CfnOutput, Stack, StackProps } from "aws-cdk-lib/core";
import { ApplicationLoadBalancedFargateService } from "aws-cdk-lib/aws-ecs-patterns";
import { Construct } from "constructs";
import { join } from "path";
import {
  Cluster,
  ContainerImage,
  CpuArchitecture,
  OperatingSystemFamily,
} from "aws-cdk-lib/aws-ecs";
import { Platform } from "aws-cdk-lib/aws-ecr-assets";

/**
 * Minimum viable infrastructure for a stateless PHP (nginx + php-fpm) container on Fargate:
 *   - VPC with public subnets only in 2 AZs (ALB requires >= 2 AZs); no NAT gateways
 *   - ECS cluster
 *   - Docker image built from the repo-root Dockerfile and pushed to the CDK assets ECR repo
 *   - Fargate task definition + service (ARM64), tasks get a public IP so they can pull from ECR
 *   - Internet-facing ALB, listener on :80, target group with health check on "/"
 *   - IAM execution role, CloudWatch log group, security groups (all created by the pattern)
 */
export class CdkStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const vpc = new Vpc(this, "Vpc", {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [{ name: "public", subnetType: SubnetType.PUBLIC }],
    });

    const cluster = new Cluster(this, "PHPCluster", { vpc });

    const service = new ApplicationLoadBalancedFargateService(this, "PHPApplication", {
      cluster,
      cpu: 256,
      memoryLimitMiB: 512,
      desiredCount: 1,
      minHealthyPercent: 100,
      circuitBreaker: { rollback: true },
      publicLoadBalancer: true,
      assignPublicIp: true,
      taskSubnets: { subnetType: SubnetType.PUBLIC },
      runtimePlatform: {
        cpuArchitecture: CpuArchitecture.ARM64,
        operatingSystemFamily: OperatingSystemFamily.LINUX,
      },
      taskImageOptions: {
        // app/ is a self-contained Docker build context (Dockerfile, src/, nginx/)
        image: ContainerImage.fromAsset(join(__dirname, "../../app"), {
          platform: Platform.LINUX_ARM64,
        }),
        containerPort: 80,
      },
    });

    service.targetGroup.configureHealthCheck({ path: "/", healthyHttpCodes: "200-399" });

    new CfnOutput(this, "Url", { value: `http://${service.loadBalancer.loadBalancerDnsName}` });
  }
}
