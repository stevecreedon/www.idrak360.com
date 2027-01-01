# Infrastructure

Terraform for www.idrak360.com, in us-east-1. Each stack is a folder:

- `state/`: the private S3 bucket that holds the state of every stack.
- `site/`: everything the website needs.

This repository is public. Do not write the AWS account ID, credentials or
state in any file here. Choose the AWS profile in your shell:

```bash
export AWS_PROFILE=<profile>
```

Run `infra/check.sh` to check every stack. It needs no AWS access.

## Change a stack

Read the plan before applying it.

```bash
cd infra/<stack>
terraform init
terraform plan -out=tfplan
```

```bash
terraform apply tfplan
rm tfplan
```

## Create the state bucket (once)

The `state` stack keeps its state in the bucket it creates, so the first apply
uses a local state file, which is then moved into the bucket. Do one step at a
time.

1. Plan with a local state file, and read the plan:

   ```bash
   cd infra/state
   printf 'terraform {\n  backend "local" {}\n}\n' > backend_override.tf
   terraform init
   terraform plan -out=tfplan
   ```

2. Create the bucket:

   ```bash
   terraform apply tfplan
   ```

3. Move the state into the bucket. Answer `yes` when asked to copy it:

   ```bash
   rm backend_override.tf tfplan
   terraform init -migrate-state
   ```

4. Check that the state is in the bucket. The first command must list the
   state file, the second four resources, and the third must show no changes:

   ```bash
   aws s3 ls s3://idrak360-terraform-state/state/
   terraform state list
   terraform plan
   ```

5. **Only if every check in step 4 is right**, delete the local copy. Until
   then it may be the only one:

   ```bash
   rm terraform.tfstate*
   ```

The bucket is protected from deletion by `prevent_destroy`.
