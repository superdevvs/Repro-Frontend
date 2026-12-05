const modernGlob = require('glob');

// ASAR supplies native Windows paths, which glob 7 treated as separators.
const legacyPathOptions = options => process.platform === 'win32'
  ? { ...options, windowsPathsNoEscape: true }
  : options;

// The existing ASAR and cleanup tools use glob's callback and synchronous APIs.
function glob(pattern, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }

  modernGlob.glob(pattern, legacyPathOptions(options)).then(matches => callback(null, matches), callback);
}

module.exports = Object.assign(glob, {
  glob,
  hasMagic: (pattern, options) => modernGlob.hasMagic(pattern, legacyPathOptions(options)),
  sync: (pattern, options) => modernGlob.globSync(pattern, legacyPathOptions(options)),
});
