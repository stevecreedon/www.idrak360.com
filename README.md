# www.idrak360.com

The website at https://www.idrak360.com: a static site built with Hugo and
served from AWS.

## Required tools

| Tool | Version |
| --- | --- |
| Hugo, extended edition | 0.162.1 |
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
