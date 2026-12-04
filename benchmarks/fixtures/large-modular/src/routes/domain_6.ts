import { Router } from "express";
export const r6 = Router();
r6.get("/v1/domain/6", (_req, res) => res.json({ ok: 6 }));
