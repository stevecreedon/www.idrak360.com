# www.idrak360.com

The website at https://www.idrak360.com: a static site built with Hugo and
served from AWS.

## Required tools

| Tool | Version |
| --- | --- |
| Hugo, extended edition | 0.162.1 (`site/bin/install-hugo.sh`) |
| Go | any recent version |
| Node.js | 22 or later |
| Terraform | 1.11 or later |
| AWS CLI | 2 |
| gitleaks | 8.19 or later (`brew install gitleaks`) |

## The site

The Hugo project is in `site/`. The theme version is pinned in `site/go.mod`.

Install the build tools once, and again after `package-lock.json` changes:

```bash
cd site
npm ci --ignore-scripts
```

Then, in `site/`:

- `npm run dev` previews the site at http://localhost:1313.
- `npm run check` builds it into `site/public` and tests the result.

## Publish

```bash
AWS_PROFILE=<profile> site/bin/publish.sh
```

This builds and tests the site, uploads it, and removes files that are no
longer part of it. Changes are live within about a minute. Nothing is uploaded
unless the build and its tests pass. If an upload fails, run it again: every
run uploads the whole site.

It only publishes to a bucket with the tag `Site=www.idrak360.com`, which
Terraform sets, because it deletes files it does not know.

The preview, checks and publishing only accept Hugo 0.162.1 extended. If
Homebrew has replaced yours, install the right version for this repository
only, without touching Homebrew's:

```bash
site/bin/install-hugo.sh
```

## Check the live site

This tests the deployed site from outside: redirects, the 404 page, security
headers, bucket access, and both pages in a real browser, including
accessibility, phone and desktop layouts, and the page without JavaScript or
Google Fonts. It expects the wording in this copy of `content/_index.md`, so
publish your changes first. In `site/`, install
the browser once, and again when the Playwright version changes:

```bash
npx playwright install --only-shell chromium
```

Check the site as visitors reach it, through DNS:

```bash
npm run check:live
```

Before www.idrak360.com has DNS records, send the same requests straight to
CloudFront instead. This needs `AWS_PROFILE`, and `terraform init` run once in
`infra/site`:

```bash
CLOUDFRONT_HOST=$(terraform -chdir=../infra/site output -raw distribution_domain) npm run check:live
```

After publishing, wait a minute before checking, so CloudFront has let go of
the old pages.

## Check the speed

This runs Lighthouse's mobile performance test on the live homepage three
times. The middle score must be 90 or higher:

```bash
site/bin/check-speed.sh
```

It needs Google Chrome, and takes a few minutes. Scores vary with your
network, so run it on a good connection with nothing else busy.

## Checks

This repository is public. **Never commit AWS credentials, or Terraform
state or plan files.**

Search the full git history, commit messages and uncommitted files for
credentials, state and plan files. Run it before every push:

```bash
scripts/check-secrets.sh
```

Check the Terraform stacks and CloudFront Functions. This needs no AWS access:

```bash
infra/check.sh
```

Test the scripts themselves:

```bash
scripts/tests/run.sh
```
