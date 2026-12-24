import {startHosted} from './hosted.mjs';
process.umask(0o077);
const server=startHosted();
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>process.exit(0)));
