module.exports = {
  hooks: {
    readPackage(pkg) {
      if (pkg.name === "tstyche") {
        delete pkg.peerDependencies.typescript;
        pkg.dependencies = {
          ...pkg.dependencies,
          typescript: "7.1.2"
        };
      }

      return pkg;
    }
  }
};
