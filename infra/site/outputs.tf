output "site_bucket" {
  description = "Bucket that site/bin/publish.sh uploads to"
  value       = aws_s3_bucket.site.bucket
}

output "distribution_domain" {
  description = "CloudFront's own address for the site"
  value       = aws_cloudfront_distribution.site.domain_name
}
