import { Router } from 'express'
import {rateLimit} from 'express-rate-limit'
import {executePrograms,executionSchema,executionAvailability} from '../studio-execution.mjs'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { HttpError, requireEdition, requireUser } from '../security.mjs'
import { projectError } from '../../shared/studio.mjs'
const revision = z.number().int().positive().max(2147483647)
const schema = z
  .object({
    title: z.string().trim().min(1).max(90),
    files: z.array(z.object({ name: z.string(), content: z.string() }).strict()).max(20),
  })
  .strict()
const uuid = z.string().uuid()
function validate(body, updating = false) {
  const parsed = (updating ? schema.extend({ revision }) : schema).parse(body)
  const reason = projectError(parsed)
  if (reason) throw new HttpError(400, reason)
  return parsed
}
function found(result) {
  if (!result.rows.length) throw new HttpError(404, 'Project not found.')
  return result.rows[0]
}
export function studioRouter(db) {
  const r = Router()
  r.use(requireEdition(8), requireUser)
  const running=new Set()
  r.get('/execute/status',(_req,res)=>res.json(executionAvailability()))
  r.post('/execute',rateLimit({windowMs:60000,limit:8,keyGenerator:req=>req.user.id,handler:(_req,res)=>res.status(429).json({error:'Execution limit reached. Wait a minute before running again.'})}),async(req,res)=>{
    const payload=executionSchema.parse(req.body),key=req.user.id
    if(running.has(key)||running.size>=4)return res.status(429).json({error:'A run is already active or the compiler is busy. Wait and retry.'})
    running.add(key)
    const controller=new AbortController(),close=()=>{if(!res.writableEnded)controller.abort()}
    res.once('close',close)
    try{const result=await executePrograms(payload,{signal:controller.signal});if(!controller.signal.aborted)res.json(result)}
    catch(e){if(!controller.signal.aborted)res.status(e instanceof HttpError?e.status:e.name==='TimeoutError'||e.name==='AbortError'?504:502).json({error:e instanceof HttpError?e.message:'The compiler did not respond in time or returned an invalid result.'})}
    finally{running.delete(key);res.off('close',close)}
  })
  r.get('/', async (req, res) => {
    res.json({
      projects: (
        await db.query(
          'SELECT id,title,updated_at,revision FROM studio_projects WHERE owner_id=$1 ORDER BY updated_at DESC',
          [req.user.id]
        )
      ).rows,
    })
  })
  r.get('/:id', async (req, res) => {
    res.json(
      found(
        await db.query(
          'SELECT id,title,updated_at,revision,files FROM studio_projects WHERE owner_id=$1 AND id=$2',
          [req.user.id, uuid.parse(req.params.id)]
        )
      )
    )
  })
  r.post('/', async (req, res) => {
    const { title, files } = validate(req.body)
    const project = await db.transaction(async (tx) => {
      await tx.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id])
      const count = (
        await tx.query('SELECT count(*)::int AS n FROM studio_projects WHERE owner_id=$1', [req.user.id])
      ).rows[0].n
      if (count >= 50)
        throw new HttpError(409, 'You have 50 projects. Export and remove an old project to make space.')
      return found(
        await tx.query(
          'INSERT INTO studio_projects(id,owner_id,title,files) VALUES($1,$2,$3,$4) RETURNING id,title,updated_at,revision',
          [randomUUID(), req.user.id, title, JSON.stringify(files)]
        )
      )
    })
    res.status(201).json(project)
  })
  for (const method of ['put', 'delete']) {
    r[method]('/:id', async (req, res) => {
      const removing = method === 'delete'
      const data = removing ? z.object({ revision }).strict().parse(req.body) : validate(req.body, true)
      const args = [req.user.id, uuid.parse(req.params.id), data.revision]
      const where = ' WHERE owner_id=$1 AND id=$2 AND revision=$3 RETURNING id,title,updated_at,revision'
      const result = await db.query(
        (removing
          ? 'DELETE FROM studio_projects'
          : 'UPDATE studio_projects SET title=$4,files=$5,revision=revision+1,updated_at=now()') + where,
        removing ? args : [...args, data.title, JSON.stringify(data.files)]
      )
      if (!result.rows.length) {
        found(
          await db.query('SELECT id FROM studio_projects WHERE owner_id=$1 AND id=$2', args.slice(0, 2))
        )
        throw new HttpError(
          409,
          'This project changed in another tab. Download your copy, then reload the page.'
        )
      }
      res.json(result.rows[0])
    })
  }
  return r
}
