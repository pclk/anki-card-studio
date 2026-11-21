import type { Page } from '@playwright/test';
/** open a tab: from the tab bar, or (phones, where Sources, Checker, Analytics and the Assistant don't fit the bar) from More */
export async function openTab(page: Page, tab: string){
 const b=page.locator(`#tabs button[data-tab=${tab}]`);
 if (await b.isVisible()) return b.click({timeout:5000});
 await page.locator('#tabMore').click({timeout:5000});
 await page.locator(`#moreList [data-go=${tab}]`).click({timeout:5000});
}
