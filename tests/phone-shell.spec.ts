import {test,expect} from '@playwright/test';
// every visit opens on Review; phones get a title bar, an icon tab bar with More, and one slim bar under the card
test.beforeEach(async ({page,request},info)=>{
 const id='shell'+Date.now().toString(36)+info.project.name;
 const headers={origin:'http://127.0.0.1:3098'};
 const cards=['a','b','c'].map(k=>({id:id+k,type:'basic',front:'Question '+k,back:'Answer '+k,tags:[],status:'new'}));
 expect((await request.put('/api/project/'+id,{headers,data:{rev:1,deck:'Shell',projectName:'Shell project',cards}})).ok()).toBeTruthy();
 await request.put('/api/projects',{headers,data:[{id,name:'Shell project',cards:3,updated:Date.now()}]});
 await page.addInitScript(id=>localStorage.setItem('acs-current',id),id);
});
test('opens on Review with the project loaded',async({page})=>{
 await page.goto('/');
 await page.waitForFunction('Store.on && curProject && S.cards.length === 3');
 await expect(page.locator('#tabs button.active')).toHaveAttribute('data-tab','review');
 await expect(page.locator('#tab-review')).toHaveClass(/active/);
 await expect(page.locator('#reviewEmpty')).toBeHidden();
 await expect(page.locator('#reviewUI')).toBeVisible();
});
test('phone: title bar, tab bar with More, and one slim bar under the card',async({page},info)=>{
 test.skip(info.project.name!=='mobile','the phone shell');
 await page.goto('/');
 await page.waitForFunction('Store.on && curProject && S.cards.length === 3');
 await expect(page.locator('#hdrProj .hp-name')).toHaveText('Shell project');
 await expect(page.locator('#tabs button[data-tab=review]')).toHaveAttribute('data-badge','3');
 // the bar sits at the bottom of the screen and holds Prompt, Review, Revise, Export and More
 const bar=(await page.locator('#tabs').boundingBox())!, vh=page.viewportSize()!.height;
 expect(Math.round(bar.y+bar.height)).toBe(vh);
 for (const t of ['sources','checker','analytics','assistant']) await expect(page.locator(`#tabs button[data-tab=${t}]`)).toBeHidden();
 await page.locator('#tabMore').click();
 await page.locator('#moreList [data-go=sources]').click();
 await expect(page.locator('#tab-sources')).toHaveClass(/active/);
 await expect(page.locator('#tabMore')).toHaveClass(/active/);
 await page.locator('#tabMore').click();
 await page.locator('#moreList [data-go=sidebar]').click();
 await expect(page.locator('body')).toHaveClass(/sb-open/);
 await page.locator('#sbHandle').click();
 await page.locator('#tabs button[data-tab=review]').click();
 // under the card: only the change box and Next, on one row, so the card gets the rest of the screen
 const mb=page.locator('#mobileBar');
 expect(await mb.locator('button:visible, textarea:visible').evaluateAll(els=>els.map(e=>e.id))).toEqual(['mbNote','mbNext']);
 expect((await mb.boundingBox())!.height).toBeLessThan(70);
 expect((await page.locator('#previewHost').boundingBox())!.height).toBeGreaterThan(page.viewportSize()!.height*0.55);
 const first=await page.evaluate('S.curId');
 await page.locator('#mbNote').fill('Shorter');
 await expect(page.locator('#mbNext')).toHaveText('Request change ›');
 await page.locator('#mbNext').click();
 await expect.poll(()=>page.evaluate(id=>(window as any).eval('cardById')(id).status,first)).toBe('change');
 await expect(page.locator('#tabs button[data-tab=review]')).toHaveAttribute('data-badge','2');
 // the card counter opens the card list
 await page.locator('#hudPos').click();
 await expect(page.locator('#reviewUI')).toHaveClass(/cards-open/);
});
test('desktop keeps the tab row',async({page},info)=>{
 test.skip(info.project.name!=='desktop','desktop layout');
 await page.goto('/');
 await page.waitForFunction('Store.on && curProject');
 for (const t of ['sources','checker','prompt','review','export']) await expect(page.locator(`#tabs button[data-tab=${t}]`)).toBeVisible();
 await expect(page.locator('#tabMore')).toBeHidden();
 await expect(page.locator('#hdrProj')).toBeHidden();
 await expect(page.locator('#mobileBar')).toBeHidden();
});
