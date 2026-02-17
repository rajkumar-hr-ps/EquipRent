// Bug 3 SOLUTION: Recursive sanitization across body, query, and params
function sanitizeValue(val) {
  if (val === null || val === undefined) return val;
  if (typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(sanitizeValue);

  const cleaned = {};
  for (const [key, value] of Object.entries(val)) {
    if (key.startsWith('$')) continue;
    cleaned[key] = sanitizeValue(value);
  }
  return cleaned;
}

function sanitizeObject(obj) {
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$')) {
      delete obj[key];
    } else if (obj[key] && typeof obj[key] === 'object') {
      obj[key] = sanitizeValue(obj[key]);
    }
  }
}

function sanitize(req, res, next) {
  if (req.body) req.body = sanitizeValue(req.body);
  if (req.query) sanitizeObject(req.query);
  if (req.params) sanitizeObject(req.params);
  next();
}

export default sanitize;
