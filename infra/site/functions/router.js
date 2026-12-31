// CloudFront Function (JavaScript runtime 2.0), run on every viewer request.
//
// - Any host other than www is redirected to www, keeping path and query.
// - Folder addresses are mapped to the index.html file inside them, because
//   the private S3 bucket has no notion of a folder's default page.

const SITE_HOST = 'www.idrak360.com';

function handler(event) {
  const request = event.request;
  const host = request.headers.host ? request.headers.host.value.toLowerCase() : '';

  if (host !== SITE_HOST) {
    // The raw query string keeps repeated and valueless parameters as sent.
    // It is undefined when the address has no "?".
    const query = request.rawQueryString();
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: {
        location: {
          value: `https://${SITE_HOST}${request.uri}${query === undefined ? '' : `?${query}`}`,
        },
      },
    };
  }

  const lastPart = request.uri.slice(request.uri.lastIndexOf('/') + 1);
  if (lastPart === '') {
    request.uri += 'index.html';
  } else if (!lastPart.includes('.')) {
    request.uri += '/index.html';
  }
  return request;
}
