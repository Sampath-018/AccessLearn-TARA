const common='if else for while break continue return switch case default const static void int double float char long short unsigned bool struct enum sizeof'
const c=common+' printf scanf puts getchar malloc free include stdio stdlib'
const cpp=common+' class public private protected namespace using std cout cin endl string vector auto template new delete'
const java='class public private protected static final void int long double float char boolean String new null true false if else for while switch case return break continue try catch throw import package extends implements System Scanner println'
const python='def class import from as if elif else for while in range return yield break continue try except finally raise with pass lambda True False None and or not print input int float str list dict tuple set len sum'
const lists={c,h:c,cpp,hpp:cpp,java,py:python,python}
export function keywordsFor(ext){return [...new Set((lists[ext]||'').split(' ').filter(Boolean))]}

