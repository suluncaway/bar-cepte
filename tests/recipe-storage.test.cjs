const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const security=require('../security');
const storage=initial=>{const m=new Map(Object.entries(initial||{}));return Object.assign(Object.create({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}),{},{map:m});};
test('restored or deleted custom recipes survive reload despite an older IndexedDB cache',async()=>{
 const source=fs.readFileSync('game.js','utf8');
 const fn=source.slice(source.indexOf('async function fetchDataWithIndexedDB()'),source.indexOf('async function fetchAndStoreData()'));
 const old={idDrink:'custom_old',strDrink:'Old',strInstructions:'Mix',customIngredients:['Gin']};
 const restored={...old,idDrink:'custom_restored',strDrink:'Çilek 🥂'};
 for(const value of [JSON.stringify([restored]),'[]',null]) {
  const local=storage(value===null?{}:{customRecipes:value});
  const sandbox={console,localStorage:local,customRecipes:value===null?[]:JSON.parse(value),currentLang:'tr',I18N:{tr:{}},BarSecurity:security,
   document:{getElementById:()=>null},fetchAndStoreData:async()=>{},autoExtractAllIngredients(){},renderIngredients(){},filterCocktails(){},
   db:{transaction:name=>({objectStore:()=>({getAll:()=>{const req={result:[old]};queueMicrotask(()=>req.onsuccess());return req;},
    count:()=>{const req={result:0};queueMicrotask(()=>req.onsuccess());return req;}})})}};
  vm.createContext(sandbox);vm.runInContext(fn,sandbox);await sandbox.fetchDataWithIndexedDB();
  const expected=value===null?[security.recipe(old)]:JSON.parse(value);
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.customRecipes)),expected);
 }
});

test('retired accounts: credentials are cleared and a lone signed-out backup returns only to an empty bar',()=>{
 const source=fs.readFileSync('game.js','utf8');
 const start=source.indexOf('(function retireLegacyAccounts()');
 const code=source.slice(start,source.indexOf('})();',start)+5);
 const run=(initial,failOn)=>{
  const values={...initial};
  const local=new Proxy(values,{get:(o,k)=>k==='getItem'?key=>key in o?o[key]:null:k==='setItem'?(key,v)=>{if(key===failOn)throw new Error('quota');o[key]=String(v);}:k==='removeItem'?key=>{delete o[key];}:o[k]});
  vm.runInNewContext(code,{localStorage:local,BarSecurity:security});return values;
 };
 const backup=JSON.stringify({data:{favorites:['11007'],customs:[],shopping:[],selected:['cin']}});
 let v=run({barcepte_reserve_license:'x',barcepte_cloud_data_a:backup,selectedIngredients:'[]'});
 assert.equal(v.barcepte_reserve_license,undefined);assert.equal(v.barcepte_cloud_data_a,undefined);assert.equal(v.selectedIngredients,'["cin"]');assert.equal(v.favoriteCocktails,'["11007"]');
 v=run({barcepte_cloud_data_a:backup,selectedIngredients:'["rom"]'});
 assert.equal(v.selectedIngredients,'["rom"]');assert.equal(v.favoriteCocktails,undefined);
 v=run({barcepte_cloud_data_a:backup,barcepte_cloud_data_b:backup});
 assert.equal(v.selectedIngredients,undefined,'two accounts: never guess whose bar this is');
 v=run({barcepte_cloud_data_a:'{broken'});assert.equal(v.barcepte_cloud_data_a,'{broken');
 v=run({barcepte_auth_user:'{"uid":"b"}',barcepte_cloud_data_a:backup});
 assert.equal(v.barcepte_auth_user,undefined);assert.equal(v.selectedIngredients,undefined,"signed-in user never sees someone else's bar");
 v=run(v);assert.equal(v.selectedIngredients,undefined,'nor on the next start');assert.ok(v.barcepte_cloud_data_a);
 const rich=JSON.stringify({data:{selected:['cin'],history:[{id:'1',drinkId:'2',name:'Mojito',createdAt:1,note:'az buz'}]}});
 v=run({barcepte_cloud_data_a:rich});assert.match(v.preparationHistory,/az buz/);assert.equal(v.barcepte_cloud_data_a,undefined);
 v=run({barcepte_cloud_data_a:rich,preparationHistory:'[{"id":"9"}]'});
 assert.equal(v.preparationHistory,'[{"id":"9"}]');assert.ok(v.barcepte_cloud_data_a,'backup stays while part of it is not restored');
 v=run({barcepte_cloud_data_a:rich},'preparationHistory');
 assert.equal(v.selectedIngredients,undefined,'a failed write is rolled back');assert.ok(v.barcepte_cloud_data_a);assert.equal(v.barcepte_accounts_retired,undefined);
});
