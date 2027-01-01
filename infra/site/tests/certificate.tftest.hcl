mock_provider "aws" {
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
}

run "certificate" {
  assert {
    condition = (
      aws_acm_certificate.site.domain_name == "www.idrak360.com" &&
      aws_acm_certificate.site.subject_alternative_names == toset(["idrak360.com"])
    )
    error_message = "The certificate must cover www and the bare domain."
  }

  assert {
    condition     = aws_acm_certificate.site.validation_method == "DNS"
    error_message = "The certificate must be validated by DNS."
  }

  assert {
    condition = {
      for host, record in aws_route53_record.certificate_validation :
      host => [record.zone_id, record.name, record.type, one(record.records)]
      } == {
      "www.idrak360.com" = ["ZTEST", "_www.www.idrak360.com.", "CNAME", "_www.acm-validations.aws."]
      "idrak360.com"     = ["ZTEST", "_bare.idrak360.com.", "CNAME", "_bare.acm-validations.aws."]
    }
    error_message = "Each name must have its own validation record in the existing zone."
  }
}
