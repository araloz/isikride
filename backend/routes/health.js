import {Router} from "express";
import {pool} from "../db.js";
import { getTimeoutWorkerStatus } from "../workers/timeoutWorker.js";

const router = Router();

router.get("/", async (req, res) =>{
    let database = "ok";
    try{
        await pool.query("SELECT 1");
    }catch(err){
        database = "hata: " + err.message;
    }

    res.json({
        status: database === "ok" ? "ok" : "degraded",
        database,
        time: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        timeoutWorker: getTimeoutWorkerStatus(),
    });
});

export default router;