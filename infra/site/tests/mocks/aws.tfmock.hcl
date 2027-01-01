mock_resource "aws_acm_certificate" {
  defaults = {
    arn = "arn:aws:acm:us-east-1:000000000000:certificate/test"
    domain_validation_options = [
      {
        domain_name           = "www.idrak360.com"
        resource_record_name  = "_www.www.idrak360.com."
        resource_record_type  = "CNAME"
        resource_record_value = "_www.acm-validations.aws."
      },
      {
        domain_name           = "idrak360.com"
        resource_record_name  = "_bare.idrak360.com."
        resource_record_type  = "CNAME"
        resource_record_value = "_bare.acm-validations.aws."
      },
    ]
  }
}

mock_data "aws_route53_zone" {
  defaults = {
    zone_id = "ZTEST"
  }
}

mock_resource "aws_s3_bucket" {
  defaults = {
    arn                         = "arn:aws:s3:::idrak360-website"
    bucket_regional_domain_name = "idrak360-website.s3.us-east-1.amazonaws.com"
  }
}

mock_resource "aws_cloudfront_function" {
  defaults = {
    arn = "arn:aws:cloudfront::000000000000:function/test"
  }
}

mock_resource "aws_cloudfront_distribution" {
  defaults = {
    arn            = "arn:aws:cloudfront::000000000000:distribution/TEST"
    domain_name    = "test.cloudfront.net"
    hosted_zone_id = "ZCLOUDFRONT"
  }
}
