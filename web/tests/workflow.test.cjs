const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
function load(file,dependencies,globals={}) {
 const exports={};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:n=>n in dependencies?dependencies[n]:require(n),AbortSignal,...globals});
 return exports;
}
test('discovery rejects invented URLs, deduplicates AI results and preserves feed facts and full requirements',async()=>{
 const url='https://remotive.com/jobs/example';
 const description='Full stack development. '.repeat(50)+'Required take-home assignment and email submission.';
 const agent=load('src/lib/agents/discoveryAgent.ts',{
  '@google/genai':{Type:{}},
  '@/lib/gemini':{isGeminiConfigured:()=>true,generateStructuredJson:async()=>({modelUsed:'mock',data:{opportunities:[{url:'https://invented.invalid/job'},{url,title:'Wrong title',organization:'Wrong company',description:'Short summary',matchScore:88},{url,matchScore:90}]}})},
 },{fetch:async u=>({ok:true,json:async()=>u.includes('remotive')?{jobs:[{url,title:'Actual role',company_name:'Actual employer',description}]}:{data:[]}})});
 const r=await agent.runOpportunityDiscoveryAgent({personal:{},skills:['React'],education:[],experience:[],preferences:{domains:[]}},'React',4);
 assert.equal(r.opportunities.length,1);
 assert.equal(r.opportunities[0].title,'Actual role');
 assert.equal(r.opportunities[0].organization,'Actual employer');
 assert.equal(r.opportunities[0].url,url);
 assert.match(r.opportunities[0].description,/Required take-home assignment/);
});
test('backup key is tried on primary permission failure without being exposed in output',async()=>{
 const attempted=[];
 class Client { constructor({apiKey}) {this.models={generateContent:async()=>{attempted.push(apiKey);if(apiKey==='primary-test')throw Object.assign(new Error('denied primary-test'),{status:403});return {text:'{"ok":true}'};}};}}
 const agent=load('src/lib/gemini.ts',{'@google/genai':{GoogleGenAI:Client,ThinkingLevel:{LOW:'low'}}},{process:{env:{GEMINI_API_KEY:'primary-test',GEMINI_FALLBACK_API_KEY:'backup-test'}}});
 const r=await agent.generateStructuredJson({systemInstruction:'test',contents:'test',responseJsonSchema:{}});
 assert.equal(r.data.ok,true);
 assert.deepEqual(attempted,['primary-test','backup-test']);
});
test('preparation rejects empty candidate profile before generating claims or fetching an employer page',async()=>{
 const agent=load('src/lib/agents/analyzePipeline.ts',{
  '@/lib/agents/eligibilityAgent':{},
  '@/lib/db':{getProfile:async()=>({personal:{fullName:'',email:''},skills:[],experience:[],education:[]}),listDocuments:async()=>[]},
  '@/lib/scraper':{safeFetchPublicOpportunity:()=>{throw Error('must not fetch');}},
 });
 await assert.rejects(()=>agent.prepareAndTailorForOpportunity({url:'https://example.com'}),/Complete your Profile/);
});
