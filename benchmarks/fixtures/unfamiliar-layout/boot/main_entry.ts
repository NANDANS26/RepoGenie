import express from 'express';
import { wireCustomDispatch } from '../core_logic/dispatch_center.ts';

const api = express();
wireCustomDispatch(api);
api.listen(8088, '127.0.0.1');
