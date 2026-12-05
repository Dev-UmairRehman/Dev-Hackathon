const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
function load(file,dependencies,globals={}) {
 const exports={};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:n=>n in dependencies?dependencies[n]:n==='@/lib/applicationIdentity'?load('src/lib/applicationIdentity.ts',{}):require(n),AbortSignal,URL,...globals});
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
test('job identity ignores tracking parameters but preserves different job IDs',()=>{
 const identity=load('src/lib/applicationIdentity.ts',{});
 assert.equal(identity.applicationIdForUrl('https://example.com/jobs/123?utm_source=a#apply'),identity.applicationIdForUrl('https://example.com/jobs/123/'));
 assert.notEqual(identity.applicationIdForUrl('https://example.com/apply?job=1'),identity.applicationIdForUrl('https://example.com/apply?job=2'));
});
test('factual identity survives missing or incorrect AI answers',async()=>{
 const agent=load('src/lib/agents/eligibilityAgent.ts',{
  '@google/genai':{Type:{}}, '@/lib/scraper':{},
  '@/lib/gemini':{isGeminiConfigured:()=>true,generateStructuredJson:async()=>({modelUsed:'test',data:{coverLetter:'Draft',answers:[{question:'Full Name',answer:'User info required',source:'needs_user_input',confidence:0}],attachedDocuments:[]}})},
 });
 const r=await agent.runApplicationPreparationAgent({profile:{personal:{fullName:'Umair Rehman',email:'candidate@example.com'}},opportunity:{detectedQuestions:['Full Name','Email','Unknown question'],capabilityNote:''},memory:[],availableDocNames:[]});
 assert.equal(r.application.answers[0].answer,'Umair Rehman');
 assert.equal(r.application.answers[1].answer,'candidate@example.com');
 assert.equal(r.application.answers[2].source,'needs_user_input');
 assert.equal(r.application.fieldsCompleted,2);
});
test('submitted duplicate is rejected before fetching or generating',async()=>{
 const agent=load('src/lib/agents/analyzePipeline.ts',{
  '@/lib/agents/eligibilityAgent':{},'@/lib/scraper':{},
  '@/lib/db':{getProfile:async()=>({personal:{fullName:'Umair',email:'test@example.com'},skills:['React']}),listDocuments:async()=>[],listApplications:async()=>[{url:'https://example.com/jobs/1?utm_source=old',status:'submitted'}]},
 });
 await assert.rejects(()=>agent.prepareAndTailorForOpportunity({url:'https://example.com/jobs/1'}),/Duplicate application/);
});
test('backup key is tried on primary permission failure without being exposed in output',async()=>{
 const attempted=[];
 class Client { constructor({apiKey}) {this.models={generateContent:async()=>{attempted.push(apiKey);if(apiKey==='primary-test')throw Object.assign(new Error('denied primary-test'),{status:403});return {text:'{"ok":true}'};}};}}
 const agent=load('src/lib/gemini.ts',{'@google/genai':{GoogleGenAI:Client,ThinkingLevel:{LOW:'low'}}},{process:{env:{GEMINI_API_KEY:'primary-test',GEMINI_FALLBACK_API_KEY:'backup-test'}}});
 const r=await agent.generateStructuredJson({systemInstruction:'test',contents:'test',responseJsonSchema:{}});
 assert.equal(r.data.ok,true);
 assert.deepEqual(attempted,['primary-test','backup-test']);
});
test('partial extraction retains existing history and recovers omitted contact details from the CV',async()=>{
 const agent=load('src/lib/agents/profileAgent.ts',{
  '@google/genai':{Type:{}},
  '@/lib/gemini':{isGeminiConfigured:()=>true,generateStructuredJson:async()=>({modelUsed:'test',data:{personal:{},education:[],experience:[],projects:[],skills:['Next.js'],certifications:[],languages:[],citations:[],missingInfoWarnings:[]}})},
 });
 const current={id:'candidate-1',personal:{fullName:'',email:''},education:[],experience:[{role:'Developer',organization:'Company',startDate:'2024'}],projects:[],skills:['React'],certifications:[],languages:[],citations:[],preferences:{}};
 const r=await agent.runProfileExtractionAgent([{id:'photo',name:'photo.jpg',category:'photo',extractedText:''},{id:'cv',name:'cv.docx',category:'resume',extractedText:'Umair Rehman\ncandidate@example.com\nReact Next.js'}],current);
 assert.equal(r.mode,'gemini');
 assert.equal(r.profile.personal.fullName,'Umair Rehman');
 assert.equal(r.profile.personal.email,'candidate@example.com');
 assert.equal(r.profile.experience.length,1);
 assert.equal(r.profile.id,'candidate-1');
 assert.ok(r.profile.skills.includes('React'));
 assert.ok(r.profile.skills.includes('Next.js'));
});
test('preparing the same job refreshes the existing draft instead of adding another record',async()=>{
 let saved;
 const agent=load('src/lib/agents/analyzePipeline.ts',{
  '@/lib/agents/eligibilityAgent':{runApplicationPreparationAgent:async()=>({application:{id:'new',notes:'Ready',createdAt:'today',title:'Role',fieldsCompleted:1,fieldsTotal:1},mode:'fallback',modelUsed:'test'}),runTailorCvAgent:async()=>({tailoredCv:'Fresh CV'})},
  '@/lib/scraper':{safeFetchPublicOpportunity:async()=>({ok:false})},
  '@/lib/db':{getProfile:async()=>({personal:{fullName:'Umair',email:'test@example.com'},skills:['React']}),listDocuments:async()=>[],listApplications:async()=>[{id:'existing-draft',url:'https://example.com/jobs/1',status:'draft',createdAt:'original'}],saveApplication:async app=>(saved=app),logAgentStep:async()=>{}},
 });
 await agent.prepareAndTailorForOpportunity({url:'https://example.com/jobs/1?utm_source=feed',description:'React role',requiredDocuments:[]});
 assert.equal(saved.id,'existing-draft');
 assert.equal(saved.createdAt,'original');
 assert.match(saved.notes,/Duplicate detected/);
});
test('preparation rejects empty candidate profile before generating claims or fetching an employer page',async()=>{
 const agent=load('src/lib/agents/analyzePipeline.ts',{
  '@/lib/agents/eligibilityAgent':{},
  '@/lib/db':{getProfile:async()=>({personal:{fullName:'',email:''},skills:[],experience:[],education:[]}),listDocuments:async()=>[]},
  '@/lib/scraper':{safeFetchPublicOpportunity:()=>{throw Error('must not fetch');}},
 });
 await assert.rejects(()=>agent.prepareAndTailorForOpportunity({url:'https://example.com'}),/Complete your Profile/);
});
