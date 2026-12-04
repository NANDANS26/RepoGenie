import { Router } from "express";
export const r10 = Router();
r10.get("/v1/domain/10", (_req, res) => res.json({ ok: 10 }));
