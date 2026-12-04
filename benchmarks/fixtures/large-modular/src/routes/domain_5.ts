import { Router } from "express";
export const r5 = Router();
r5.get("/v1/domain/5", (_req, res) => res.json({ ok: 5 }));
