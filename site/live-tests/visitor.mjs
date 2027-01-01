// Requests the live site as a visitor would, without following redirects.
//
// With CLOUDFRONT_HOST set, the site's own addresses are looked up at that
// host, so the suite works before the website has DNS records. The hostname
// sent, and the certificate check, are the same either way.
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';

export const SITE = 'https://www.idrak360.com';
export const cloudFront = process.env.CLOUDFRONT_HOST;

// An empty value means that reading the address failed. Carrying on would
// quietly test something else.
if (cloudFront !== undefined && !/^[a-z0-9]+\.cloudfront\.net$/.test(cloudFront)) {
  throw new Error(`CLOUDFRONT_HOST is '${cloudFront}', which is not a CloudFront address.`);
}

const isOurs = (host) => host === 'idrak360.com' || host === 'www.idrak360.com';
const lookup = (host, options, done) => dns.lookup(cloudFront && isOurs(host) ? cloudFront : host, options, done);

/** Resolves to the status, headers and body. Rejects if the certificate is not valid. */
export const request = (address) =>
  new Promise((resolve, reject) => {
    const { get } = address.startsWith('https:') ? https : http;
    get(address, { lookup, agent: false, timeout: 15_000 }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (part) => (body += part));
      response.on('error', reject);
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }));
    })
      .on('timeout', function () {
        this.destroy(new Error(`No answer from ${address} within 15 seconds`));
      })
      .on('error', reject);
  });
