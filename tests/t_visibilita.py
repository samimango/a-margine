"""Ascolta e Progressi spenti di serie: niente in Oggi, nel lettore e nelle statistiche; interruttori «Mostra …» in Impostazioni."""
from harness import *

@test()
def spenti_di_serie_e_interruttori(env, dev):
    pg = env.new(dev, storage={'margine.show.ascolta': '0', 'margine.show.progressi': '0', 'margine.pos': json.dumps([42, 3, 16])})
    check(pg.locator('#resGo').count() == 1); check(pg.locator('.hero-btns .pill.glass-btn').count() == 0, 'Ascolta nascosto in Oggi')
    check(pg.locator('#stats, .stats').first.is_hidden() if pg.locator('.stats').count() else True, 'cifre di Progressi nascoste')
    pg.click('#settingsBtn'); pg.wait_for_selector('[data-section="Ascolto"]')
    check(pg.locator('#ascoltaVoceRow').count() == 0, 'voce di Ascolta nascosta')
    check(pg.locator('[data-section="Studio"] .row:not(.custom):has-text("Progressi")').count() == 0, 'riga Progressi nascosta')
    eq(pg.get_attribute('[role=switch][aria-label="Mostra Ascolta"]', 'aria-checked'), 'false')
    eq(pg.get_attribute('[role=switch][aria-label="Mostra Progressi"]', 'aria-checked'), 'false')
    pg.click('[role=switch][aria-label="Mostra Ascolta"]'); pg.wait_for_timeout(150)
    eq(ls(pg, 'margine.show.ascolta'), '1'); eq(pg.get_attribute('[role=switch][aria-label="Mostra Ascolta"]', 'aria-checked'), 'true')
    check(pg.locator('#ascoltaVoceRow').count() == 1, 'voce di Ascolta visibile dopo l\'interruttore')
    pg.click('[role=switch][aria-label="Mostra Progressi"]'); pg.wait_for_timeout(150)
    check(pg.locator('[data-section="Studio"] .row:not(.custom):has-text("Progressi")').count() == 1, 'Progressi riappare')
    pg.click('#tabs [data-go=oggi]'); pg.wait_for_timeout(200)
    pg.reload(); pg.wait_for_selector('#greet'); pg.wait_for_timeout(250)
    check(pg.locator('.hero-btns .pill.glass-btn').count() == 1, 'Ascolta visibile in Oggi dopo il ricaricamento')
