mock_provider "aws" {
  source = "./tests/mocks"
}

run "site_addresses" {
  assert {
    condition = {
      for key, record in aws_route53_record.site :
      key => [record.zone_id, record.name, record.type, one(record.alias).name, one(record.alias).zone_id]
      } == {
      "www.idrak360.com A"    = ["ZTEST", "www.idrak360.com", "A", "test.cloudfront.net", "ZCLOUDFRONT"]
      "www.idrak360.com AAAA" = ["ZTEST", "www.idrak360.com", "AAAA", "test.cloudfront.net", "ZCLOUDFRONT"]
      "idrak360.com A"        = ["ZTEST", "idrak360.com", "A", "test.cloudfront.net", "ZCLOUDFRONT"]
      "idrak360.com AAAA"     = ["ZTEST", "idrak360.com", "AAAA", "test.cloudfront.net", "ZCLOUDFRONT"]
    }
    error_message = "www and the bare domain must each point at the distribution over IPv4 and IPv6."
  }
}
