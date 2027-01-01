terraform {
  required_version = "~> 1.11"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
  }

  # This stack keeps its state in the bucket it creates. See ../README.md for
  # the one-time setup. The AWS profile comes from AWS_PROFILE.
  backend "s3" {
    bucket       = "idrak360-terraform-state"
    key          = "state/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = "us-east-1"
}
