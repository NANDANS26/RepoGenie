import { Router } from "express";
export const r4 = Router();
r4.get("/v1/domain/4", (_req, res) => res.json({ ok: 4 }));
