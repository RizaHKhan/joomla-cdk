# Welcome to your CDK TypeScript project

This is a blank project for CDK development with TypeScript.

The `cdk.json` file tells the CDK Toolkit how to execute your app.

## Architecture

Infrastructure defined in `lib/app-stack.ts` (`AppStack`):

```mermaid
flowchart LR
    user(["User / Browser"])

    subgraph aws["AWS Account"]
        ecr[("ECR<br/>Joomla image (ARM64)<br/>built from ../app")]
        sm[["Secrets Manager<br/>DB password"]]

        subgraph vpc["VPC (2 AZs, no NAT gateways)"]
            subgraph public["Public subnets"]
                alb["Application Load Balancer<br/>internet-facing, HTTP :80"]
                subgraph cluster["ECS Cluster"]
                    task["Fargate service<br/>1 task, 0.5 vCPU / 1 GiB, ARM64<br/>public IP, ECS Exec enabled"]
                end
            end

            subgraph isolated["Isolated subnets (no internet route)"]
                rds[("RDS MySQL 8.4<br/>db.t4g.micro, single-AZ<br/>20 GB gp3, no backups")]
                efs[("EFS<br/>access point /joomla<br/>uid/gid 33, encrypted")]
            end
        end
    end

    user -->|"HTTP :80"| alb
    alb -->|"HTTP :80<br/>health check /"| task
    task -->|"MySQL :3306"| rds
    task -->|"NFS :2049 (TLS, IAM)<br/>mounted at /var/www/html"| efs
    task -.->|"pull image"| ecr
    task -.->|"JOOMLA_DB_PASSWORD"| sm
    rds -.->|"generated credentials"| sm
```

Notes:

* Fargate tasks run in public subnets with a public IP so they can reach ECR and Secrets Manager without a NAT gateway.
* Only the Fargate service's security group is allowed into RDS (3306) and EFS (2049).
* RDS and EFS both use `RemovalPolicy.DESTROY`, so `cdk destroy` deletes all data.
* Stack outputs: `Url`, `DbEndpoint`, `FileSystemId`, `DbSecretArn`.

## Useful commands

* `npm run build`   type-check the project
* `npm run watch`   watch for changes and type-check
* `npm run test`    perform the jest unit tests
* `npx cdk deploy`  deploy this stack to your default AWS account/region
* `npx cdk diff`    compare deployed stack with current state
* `npx cdk synth`   emits the synthesized CloudFormation template
* 
CdkStack.DbEndpoint = cdkstack-databaseb269d8bb-wzpi9sgqg0wv.c4vms82yqbo9.us-east-1.rds.amazonaws.com
CdkStack.DbSecretArn = arn:aws:secretsmanager:us-east-1:525391386837:secret:CdkStackDatabaseSecretB0486-H438fJuI21EW-fnKh8V
CdkStack.FileSystemId = fs-0077b42858a6ff70c
CdkStack.PHPApplicationLoadBalancerDNS64505D94 = CdkSta-PHPAp-ZTcJcHv6gCmm-154361545.us-east-1.elb.amazonaws.com
CdkStack.PHPApplicationServiceURLBE624337 = http://CdkSta-PHPAp-ZTcJcHv6gCmm-154361545.us-east-1.elb.amazonaws.com
CdkStack.Url = http://CdkSta-PHPAp-ZTcJcHv6gCmm-154361545.us-east-1.elb.amazonaws.com
