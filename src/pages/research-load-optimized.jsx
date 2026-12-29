import {lazy} from 'react'
export const Research=lazy(()=>import('./Research'))
export const Comparison=lazy(()=>import('./Research').then(m=>({default:m.Comparison})))

