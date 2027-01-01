# Go live

Puts the website on https://www.idrak360.com and https://idrak360.com. The
domain already uses Route 53, so going live only means adding four records,
defined in `infra/site/dns.tf`: an IPv4 (A) and an IPv6 (AAAA) record for each
name, pointing at the CloudFront distribution.

Choose the AWS profile in your shell first:

```bash
export AWS_PROFILE=<profile>
```

## Before

Every step must pass.

1. The site works at its CloudFront address. In `site/`:

   ```bash
   CLOUDFRONT_HOST=$(terraform -chdir=../infra/site output -raw distribution_domain) npm run check:live
   ```

2. The existing DNS records are intact:

   ```bash
   scripts/check-dns-records.sh
   ```

3. Nobody has added A, AAAA or CNAME records at `www.idrak360.com` or
   `idrak360.com` in Route 53. If someone has, stop and find out why.

## Go live

1. In `infra/site/`, make the plan. It must show four records to add, and
   nothing to change or destroy:

   ```bash
   terraform plan -out=tfplan
   ```

2. Apply it:

   ```bash
   terraform apply tfplan
   ```

Someone who looked up the site shortly before may have to wait up to 15
minutes, because DNS servers also remember that a name does not exist.

## After

1. Check the live site through normal DNS. In `site/`:

   ```bash
   npm run check:live
   ```

2. Run `scripts/check-dns-records.sh` again. The apps and email must be
   unchanged.

## Undo

This takes the site off the domain and leaves everything else in place. In
`infra/site/`, plan the removal. It must show only the four records being
destroyed:

```bash
terraform plan -destroy -target=aws_route53_record.site -out=tfplan
```

```bash
terraform apply tfplan
```

Browsers that have visited the site only accept https for these two names for
a year, so anything that replaces the site must also use https. Subdomains are
not affected.

To keep the site off, also remove `infra/site/dns.tf` and its test. Otherwise
the next apply puts the records back.

## Record: 1 January 2027

- All 17 live checks passed at the CloudFront address before, and through
  normal DNS after. The 11 existing DNS records were intact both times.
- Public DNS servers had the new addresses within minutes. The owner's router
  remembered for longer that the names did not exist.
- A homepage change was visible 76 seconds after starting the publish command.
- An upload made to fail partway stopped with exit code 1 and "FAILED at step:
  Upload pages", and the site kept showing the earlier page. After a rerun,
  all 10 live files matched the built site.
- The undo plan showed only the four website records being destroyed. It was
  not applied.
