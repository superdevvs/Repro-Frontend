const tar = require('tar');

// node-gyp 12 passes extract() as the destination of stream.pipeline().
// Its async destination form supplies the input iterable tar 8 expects.
// Local header archives already use tar 8's file API.
// Remove when the node-gyp version used by @electron/rebuild supports tar 8.
exports.extract = function extract(options) {
  if (options.file) return tar.extract(options);
  return input => tar.extract({ ...options, input });
};
