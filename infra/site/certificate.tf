locals {
  site_host   = "www.idrak360.com"
  bare_domain = "idrak360.com"
}

# The zone is live and managed elsewhere, and also serves the apps and email.
# This stack only looks it up and adds records of its own.
data "aws_route53_zone" "main" {
  name         = local.bare_domain
  private_zone = false
}

# CloudFront only accepts certificates from us-east-1.
resource "aws_acm_certificate" "site" {
  domain_name               = local.site_host
  subject_alternative_names = [local.bare_domain]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

# Proves to AWS that we control the domain. The records must stay, because AWS
# checks them again each time it renews the certificate.
resource "aws_route53_record" "certificate_validation" {
  for_each = toset([local.site_host, local.bare_domain])

  zone_id = data.aws_route53_zone.main.zone_id
  name    = one([for o in aws_acm_certificate.site.domain_validation_options : o.resource_record_name if o.domain_name == each.key])
  type    = one([for o in aws_acm_certificate.site.domain_validation_options : o.resource_record_type if o.domain_name == each.key])
  records = [one([for o in aws_acm_certificate.site.domain_validation_options : o.resource_record_value if o.domain_name == each.key])]
  ttl     = 300
}

# Waits until the certificate is issued.
resource "aws_acm_certificate_validation" "site" {
  certificate_arn         = aws_acm_certificate.site.arn
  validation_record_fqdns = [for record in aws_route53_record.certificate_validation : record.fqdn]

  timeouts {
    create = "15m"
  }
}
