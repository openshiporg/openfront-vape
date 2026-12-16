const {readFileSync}=require('node:fs'),{stripTypeScriptTypes}=require('node:module'),assert=require('node:assert/strict'),test=require('node:test')
const src=path=>readFileSync(process.cwd()+'/features/'+path+'.tsx','utf8')
const bind=(env,body)=>Function(...Object.keys(env),stripTypeScriptTypes('function run(){'+body+'}').concat('\nreturn run()'))(...Object.values(env))
const pdp='storefront/modules/products/components/product-actions/'
const product=src(pdp+'index'),mobile=src(pdp+'mobile-actions')
function shop(addToCart,extra={}){
 const s={busy:false,error:null}
 s.add=bind({variant:{id:'v'},isValidVariant:true,inStock:true,disabled:false,countryCode:'us',addToCart,setIsAdding:v=>s.busy=v,setAddError:v=>s.error=v,addingRef:{current:false},...extra},product.slice(product.indexOf('  const handleAddToCart'),product.indexOf('  };',product.indexOf('  const handleAddToCart'))+4)+'return handleAddToCart')
 return s
}
test('cart transport failure recovers without exposing internals',async()=>{
 let calls=0
 const s=shop(async()=>{if(!calls++)throw Error('private')})
 await s.add();assert.equal(s.busy,false);assert.match(s.error,/bag/i);assert.ok(!s.error.includes('private'));assert.equal(await s.add(),true);assert.equal(s.error,null)
})
test('returned cart errors keep options open; confirmed success closes',async()=>{
 let open=true,failed=true
 const s=shop(async()=>failed?'private':undefined)
 const click=bind({handleAddToCart:s.add,setIsOpen:v=>open=v},'return '+mobile.split('onClick={async () => {')[1].split('}}')[0].replace(/^/,'async () => {')+'}')
 await click();assert.equal(open,true);assert.match(s.error,/bag/i);failed=false;await click();assert.equal(open,false)
})
test('overlapping add sends one unit',async()=>{
 const calls=[];const s=shop(async x=>{calls.push(x)})
 await Promise.all([s.add(),s.add()]);assert.deepEqual(calls,[{variantId:'v',quantity:1,countryCode:'us'}])
})
