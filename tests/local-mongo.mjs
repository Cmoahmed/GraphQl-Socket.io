import { existsSync } from 'node:fs';

// Prefer an installed Windows binary for disposable test instances.
if (process.platform === 'win32' && !process.env.MONGOMS_SYSTEM_BINARY) {
  for (const version of ['9.0', '8.2', '8.0']) {
    const path = process.env.ProgramFiles + '/MongoDB/Server/' + version + '/bin/mongod.exe';
    if (existsSync(path)) {
      process.env.MONGOMS_SYSTEM_BINARY = path;
      process.env.MONGOMS_SYSTEM_BINARY_VERSION_CHECK = 'false';
      break;
    }
  }
}
