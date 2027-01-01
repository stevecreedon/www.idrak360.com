# The website's own addresses. Adding these records is what puts the site
# live. See docs/runbooks/go-live.md, also for how to undo it.
#
# allow_overwrite stays off, so this fails instead of replacing a record that
# someone else has added at one of these names.
resource "aws_route53_record" "site" {
  for_each = {
    for pair in setproduct([local.site_host, local.bare_domain], ["A", "AAAA"]) :
    "${pair[0]} ${pair[1]}" => { name = pair[0], type = pair[1] }
  }

  zone_id = data.aws_route53_zone.main.zone_id
  name    = each.value.name
  type    = each.value.type

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}
