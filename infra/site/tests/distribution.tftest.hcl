mock_provider "aws" {
  source = "./tests/mocks"
}

run "bucket_is_private" {
  assert {
    condition = alltrue([
      aws_s3_bucket_public_access_block.site.bucket == aws_s3_bucket.site.id,
      aws_s3_bucket_public_access_block.site.block_public_acls,
      aws_s3_bucket_public_access_block.site.block_public_policy,
      aws_s3_bucket_public_access_block.site.ignore_public_acls,
      aws_s3_bucket_public_access_block.site.restrict_public_buckets,
    ])
    error_message = "All public access to the site bucket must be blocked."
  }

  assert {
    condition = jsondecode(aws_s3_bucket_policy.site.policy).Statement == [{
      Sid       = "ReadFromSiteDistributionOnly"
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "arn:aws:s3:::idrak360-website/*"
      Condition = { StringEquals = { "AWS:SourceArn" = "arn:aws:cloudfront::000000000000:distribution/TEST" } }
    }]
    error_message = "Only this distribution may read the site bucket."
  }

  assert {
    condition     = one(aws_cloudfront_distribution.site.origin).origin_access_control_id == aws_cloudfront_origin_access_control.site.id
    error_message = "CloudFront must read the bucket through Origin Access Control."
  }

  assert {
    condition     = output.site_bucket == "idrak360-website" && aws_s3_bucket.site.tags["Site"] == "www.idrak360.com"
    error_message = "The publish command needs the site_bucket output and the Site tag."
  }
}

run "distribution" {
  assert {
    condition     = aws_cloudfront_distribution.site.aliases == toset(["www.idrak360.com", "idrak360.com"])
    error_message = "The distribution must serve www and the bare domain."
  }

  assert {
    condition     = aws_cloudfront_distribution.site.default_cache_behavior[0].viewer_protocol_policy == "redirect-to-https"
    error_message = "http must redirect to https."
  }

  assert {
    condition     = length(aws_cloudfront_distribution.site.ordered_cache_behavior) == 0
    error_message = "A second cache behaviour would need its own https redirect and headers policy."
  }

  assert {
    condition = {
      for e in aws_cloudfront_distribution.site.custom_error_response :
      e.error_code => [e.response_code, e.response_page_path, e.error_caching_min_ttl]
      } == {
      403 = [404, "/404.html", 60]
      404 = [404, "/404.html", 60]
    }
    error_message = "403 and 404 from S3 must both show the 404 page with status 404."
  }

  assert {
    condition = (
      one(aws_cloudfront_distribution.site.default_cache_behavior[0].function_association).event_type == "viewer-request" &&
      one(aws_cloudfront_distribution.site.default_cache_behavior[0].function_association).function_arn == aws_cloudfront_function.router.arn &&
      aws_cloudfront_function.router.code == file("functions/router.js")
    )
    error_message = "The router function must run on every viewer request."
  }

  assert {
    condition = (
      aws_cloudfront_distribution.site.default_cache_behavior[0].cache_policy_id == aws_cloudfront_cache_policy.site.id &&
      aws_cloudfront_cache_policy.site.min_ttl == 0 &&
      aws_cloudfront_cache_policy.site.max_ttl == 31536000
    )
    error_message = "Caching must follow each file's Cache-Control header."
  }
}

run "security_headers" {
  assert {
    condition     = aws_cloudfront_distribution.site.default_cache_behavior[0].response_headers_policy_id == aws_cloudfront_response_headers_policy.site.id
    error_message = "The headers policy must be used by the distribution."
  }

  assert {
    condition = (
      aws_cloudfront_response_headers_policy.site.security_headers_config[0].strict_transport_security[0].access_control_max_age_sec == 31536000 &&
      aws_cloudfront_response_headers_policy.site.security_headers_config[0].strict_transport_security[0].include_subdomains == false
    )
    error_message = "Strict-Transport-Security must be sent, and must not include subdomains."
  }

  assert {
    condition     = aws_cloudfront_response_headers_policy.site.security_headers_config[0].content_security_policy[0].content_security_policy == "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com"
    error_message = "Content-Security-Policy must allow only this site and Google Fonts, plus inline scripts and styles."
  }

  assert {
    condition     = length(aws_cloudfront_response_headers_policy.site.security_headers_config[0].content_type_options) == 1
    error_message = "X-Content-Type-Options must be sent."
  }

  assert {
    condition     = aws_cloudfront_response_headers_policy.site.security_headers_config[0].frame_options[0].frame_option == "DENY"
    error_message = "X-Frame-Options must be DENY."
  }

  assert {
    condition     = aws_cloudfront_response_headers_policy.site.security_headers_config[0].referrer_policy[0].referrer_policy == "strict-origin-when-cross-origin"
    error_message = "Referrer-Policy must be sent."
  }
}
