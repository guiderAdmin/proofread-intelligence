// Optional persistent worker. Uses the same Mongo claims as browser requests.
const {loadEnvConfig}=require("@next/env");loadEnvConfig(process.cwd(),false);
(async()=>{
  const {connectDb}=await import("../src/shared/server/db.js");
  const {runWorkerSlice,recoverWorkerOnStartup}=await import("../src/features/proofreader/server/services/queue.js");
  let stopped=false;process.on("SIGTERM",()=>{stopped=true;});process.on("SIGINT",()=>{stopped=true;});
  await connectDb();
  await recoverWorkerOnStartup();
  // After a short outage, interrupted claims can still look fresh at boot. Check
  // again once they have missed enough heartbeats to be provably dead.
  setTimeout(()=>{if(!stopped)recoverWorkerOnStartup();},210_000).unref();
  while(!stopped) {
    try{await runWorkerSlice();}catch{process.stderr.write("Worker request failed; saved claims can recover.\n");}
    if(!stopped)await new Promise(resolve=>setTimeout(resolve,3000));
  }
  await require("mongoose").disconnect();
})().catch((err)=>{process.stderr.write(`Worker configuration is unavailable: ${err?.stack || err?.message || err}\n`);process.exitCode=1;});
