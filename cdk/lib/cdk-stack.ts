import { SubnetType, Vpc } from "aws-cdk-lib/aws-ec2";
import { Stack, StackProps } from "aws-cdk-lib/core";
import { ApplicationLoadBalancedFargateService } from "aws-cdk-lib/aws-ecs-patterns";
import { Construct } from "constructs";
import { join } from "path";
import { Cluster, ContainerImage } from "aws-cdk-lib/aws-ecs";
import { Platform } from "aws-cdk-lib/aws-ecr-assets";

export class CdkStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const vpc = new Vpc(this, "Vpc", {
      maxAzs: 2,
      natGateways: 1,
      subnetConfiguration: [{ name: "public", subnetType: SubnetType.PUBLIC }],
    });

    const cluster = new Cluster(this, "PHPCluster", {
      vpc,
      defaultCloudMapNamespace: {
        name: "app-cluster",
      },
    });

    new ApplicationLoadBalancedFargateService(this, "PHPApplication", {
      cluster,
      cpu: 256,
      taskSubnets: {
        subnetType: SubnetType.PUBLIC,
      },
      taskImageOptions: {
        environment: { },
        image: ContainerImage.fromAsset(join(__dirname, "../../app"), {
          platform: Platform.LINUX_ARM64,
        }),
        containerPort: 80,
      },
    });
  }
}
