// Context interactions (E key), door markers and objective beams
import * as THREE from 'three';
import { fmtQAR } from './util.js';
import { CURB } from './config.js';

export class Interact {
  constructor(G) {
    this.G = G; this.cur = null; this.holdT = 0; this.greeted = new WeakSet();
    const ringGeo = new THREE.RingGeometry(0.75, 0.95, 32).rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8, depthWrite: false });
    this.rings = []; for (let k = 0; k < 14; k++) { const m = new THREE.Mesh(ringGeo, this.ringMat); m.visible = false; m.renderOrder = 2; G.scene.add(m); this.rings.push(m); }
    const beamGeo = new THREE.CylinderGeometry(1.2, 1.2, 120, 16, 1, true); beamGeo.translate(0, 60, 0);
    this.beams = []; for (let k = 0; k < 8; k++) { const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); m.visible = false; G.scene.add(m); this.beams.push(m); }
  }

  candidates() {
    const G = this.G, P = G.player, out = [];
    if (G.mode === 'inside') return [...G.interiors.interactables(), ...G.quests.interactables(), ...this.remoteCandidates(), ...this.greetings(G.crowd.near(P.pos, 2.2)), ...G.social.seats()];
    const S = G.state;
    for (const p of G.world.pois) {
      if (Math.abs(p.x - P.pos.x) > 4 || Math.abs(p.z - P.pos.z) > 4 || p.type === 'fuel') continue;
      if (p.type === 'property') {
        const own = S.properties.includes(p.id);
        out.push({ x: p.x, z: p.z, r: 2.4, label: own ? `Your home: ${p.name}` : `${p.name} — look inside or buy (${fmtQAR(p.price)})`, action: () => G.homes.door(p) });
      } else if (p.type === 'taxi') {
        out.push({ x: p.x, z: p.z, r: 2.4, label: 'Rawa Taxi Depot & Doha Drive Car Rental office', action: () => G.ui.menu({ title: '🚕 Rawa Taxi Depot', subtitle: 'Taxi shifts start when you get into a taxi in the lot (F). The car rental company here is for sale.', items: [{ label: '🚕 How do I drive a taxi?', action: () => { G.ui.closeAll(); G.ui.toast('🚕 Walk to a taxi in the car park and press F.'); } }, { label: '🔑 Doha Drive Car Rental (business)', sub: S.businesses.includes(p.id) ? 'Manage' : 'For sale', action: () => G.interiors.businessMenu(p) }] }) });
      } else out.push({ x: p.x, z: p.z, r: 2.4, label: `Enter ${p.name}`, action: () => G.interiors.enter(p) });
    }
    out.push(...G.deeds.interactables(), ...G.missions.interactables(), ...G.quests.interactables(), ...G.fest.interactables(), ...this.remoteCandidates());
    out.push(...this.greetings(G.npcs.near(P.pos, 3)), ...G.social.seats(), ...G.social.interactables()); return out;
  }

  // greet people near you, then talk to them
  greetings(list) {
    const G = this.G, P = G.player, S = G.state, out = []; let best = null, bd = 2.4;
    for (const n of list) {
      if (n.special || n.state === 'down' || n.state === 'flee' || n.from) continue;
      const d = Math.hypot(n.pos.x - P.pos.x, n.pos.z - P.pos.z); if (d < bd) { bd = d; best = n; }
    }
    if (best && best.known && best.who) out.push({ x: best.pos.x, z: best.pos.z, r: 2.4, label: `Talk to ${best.name}`, action: () => G.npcs.talk(best) });
    else if (best) out.push({ x: best.pos.x, z: best.pos.z, r: 2.4, label: 'Greet: "As-salamu alaykum"', action: () => {
      G.npcs.greet(best); G.missions.onEvent('greet');
      if (S.greetDay !== S.day) { S.greetDay = S.day; S.greetN = 0; }
      const key = best.who || best; if (!this.greeted.has(key) && S.greetN < 20) { this.greeted.add(key); S.greetN++; G.eco.deed(1, 'Greeted someone with salam', 'greeting'); }
    } });
    return out;
  }

  remoteCandidates() {
    const G = this.G, net = G.net, P = G.player;
    if (!net || !net.online) return [];
    let best = null, bd = 2.6;
    for (const r of net.players.values()) {
      if (!r.root.visible || r.vehicle || r.ride) continue;
      const d = Math.hypot(r.pos.x - P.pos.x, r.pos.z - P.pos.z); if (d < bd) { bd = d; best = r; }
    }
    if (!best) return [];
    const r = best;
    return [{ x: r.pos.x, z: r.pos.z, r: 2.6, label: `Talk to ${r.name}`, action: () => this.playerMenu(r) }];
  }
  playerMenu(r) {
    const G = this.G, net = G.net, S = G.state;
    const help = (kind, after) => net.act('help', { to: r.id, kind }).then(res => { if (res.ok) { G.quests?.emit('mp:help'); after && after(); } else G.ui.toast('⚠ ' + res.err); });
    const items = [
      { label: '👋 Greet: "As-salamu alaykum"', action: () => { G.ui.closeAll(); help('greet'); G.social.gesture('salam'); } },
      { label: '🤝 Shake hands', action: () => { G.ui.closeAll(); G.social.askShake(r); } },
      { label: '💧 Give a bottle of water', sub: S.inventory.water ? `You have ${S.inventory.water}` : 'You have none — buy at a grocery', disabled: !S.inventory.water, action: () => { G.ui.closeAll(); S.inventory.water--; if (!S.inventory.water) delete S.inventory.water; help('water', () => G.ui.toast(`💧 You gave ${r.name} water.`)); } },
      ...[100, 500, 1000].map(a => ({ label: `🎁 Gift ${fmtQAR(a)}`, disabled: S.money < a, action: () => { G.ui.closeAll(); net.act('gift', { to: r.id, amt: a }).then(res => { if (res.ok) { G.ui.toast(`🎁 You gave ${r.name} ${fmtQAR(a)}.`); G.quests?.emit('mp:help'); } else G.ui.toast('⚠ ' + res.err); }); } })),
      { label: '🤲 Help them up', sub: r.anim === 'down' ? 'They are hurt' : 'Only when someone is hurt', disabled: r.anim !== 'down', action: () => { G.ui.closeAll(); help('up', () => G.ui.toast(`🤲 You helped ${r.name} up.`)); } },
      { label: net.isFriend(r.id) ? '★ Already friends' : '👥 Add as friend', disabled: net.isFriend(r.id), action: () => { G.ui.closeAll(); net.send({ t: 'friendAdd', name: r.name }); G.ui.toast(`👥 Friend request sent to ${r.name}.`); } },
    ];
    if (S.vehicles.length) items.push({ label: '🚗 Offer to sell a car', sub: 'Money and papers change hands safely', action: () => G.cars.offerTo(r) });
    if (S.businesses.length) items.push({ label: '🤝 Offer a business partnership', action: () => G.ui.menu({ title: 'Which business?', items: S.businesses.map(id => { const p = G.world.pois.find(q => q.id === id); return { label: p.name, action: () => { G.ui.closeAll(); net.act('bizinvite', { to: r.id, biz: id }).then(res => G.ui.toast(res.ok ? `📨 Offer sent to ${r.name}.` : '⚠ ' + res.err)); } }; }) }) });
    G.ui.menu({ title: `👤 ${r.name}`, subtitle: 'A real player in your session.', items });
  }

  update(dt) {
    const G = this.G, P = G.player, inp = G.input;
    this.updateMarkers(dt);
    const helping = P.state === 'busy' && P.busyMode === 'help';
    document.body.classList.toggle('atwheel', P.state === 'drive'); const wheel = P.state === 'drive' && !G.ui.modalOpen && !G.fading && G.cars.spotAtWheel(); if (wheel) { if (this.wl !== wheel.label) { this.wl = wheel.label; G.ui.prompt(wheel.label, 'E'); } if (inp.pressed('KeyE')) { this.wl = null; wheel.action(); } return; } this.wl = null;
    if (G.ui.modalOpen || G.fading || G.homes.deco || P.flying || (P.state !== 'foot' && !helping)) { G.ui.prompt(null); this.holdT = 0; return; }
    let best = null, bd = 1e9;
    for (const c of this.candidates()) {
      const d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z);
      if (d < c.r && d + (c.w || 0) < bd) { bd = d + (c.w || 0); best = c; }
    }
    // vehicle prompt
    if (!best && P.state === 'foot' && G.mode !== 'inside') {
      const v = G.vehicles.nearest(P.pos, 3.2);
      if (v && v.remote) { G.ui.prompt(`Ask ${v.remote.name} for a ride`, 'F'); return; }
      if (v && !v.ai) {
        const own = P.canUse(v);
        G.ui.prompt(own === 'taxi' ? 'Start Rawa taxi shift' : own ? `Enter ${v.model.brand} ${v.model.name}` : 'Locked (not your vehicle)', 'F');
        return;
      }
    }
    if (!best) { G.ui.prompt(null); if (this.cur && this.cur.cancel) this.cur.cancel(); this.cur = null; this.holdT = 0; return; }
    if (best.hold) {
      if (inp.down('KeyE') || (inp.pad && inp.pad.buttons[2]?.pressed)) {
        this.holdT += dt; if (best.onHold) best.onHold(this.holdT / best.hold);
        G.ui.prompt(best.label, 'E', Math.min(1, this.holdT / best.hold));
        if (this.holdT >= best.hold) { this.holdT = 0; best.action(); }
      } else { if (this.holdT > 0 && best.cancel) best.cancel(); this.holdT = 0; G.ui.prompt(best.label, 'E'); }
    } else {
      G.ui.prompt(best.label, 'E');
      if (inp.pressed('KeyE')) { G.audio.click(); best.action(); }
    }
    this.cur = best;
  }

  updateMarkers(dt) {
    const G = this.G, P = G.player.vehicle ? G.player.vehicle.pos : G.player.pos;
    const t = G.clock.total;
    let k = 0;
    if (G.mode !== 'inside') {
      for (const p of G.world.pois) {
        if (k >= this.rings.length) break; if (p.type === 'fuel') continue;
        const d = Math.hypot(p.x - P.x, p.z - P.z); if (d > 45) continue;
        const r = this.rings[k++]; r.visible = true; r.position.set(p.x, G.world.heightAt(p.x, p.z) + 0.05, p.z);
        r.scale.setScalar(1 + Math.sin(t * 3 + p.x) * 0.06);
      }
    } else {
      const L = [...G.interiors.spots, ...G.quests.insideSpots()].filter(s => !s.quiet); if (L.length > this.rings.length) L.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
      for (const s of L) { if (k >= this.rings.length) break; const r = this.rings[k++]; r.visible = true; r.position.set(s.x, 0.03, s.z); r.scale.setScalar(1 + Math.sin(t * 3) * 0.06); }
    }
    for (; k < this.rings.length; k++) this.rings[k].visible = false;
    this.ringMat.opacity = 0.55 + Math.sin(t * 4) * 0.2;
    // beams
    const marks = [];
    if (G.mode !== 'inside') {
      marks.push(...G.missions.markers().map(m => ({ ...m, c: 0xffd34d })), ...G.quests.markers().map(m => ({ ...m, c: 0xffd34d })));
      marks.push(...G.deeds.markers().filter(m => m.beam || Math.hypot(m.x - P.x, m.z - P.z) < 400).map(m => ({ ...m, c: 0x3ddc84 })));
      if (G.ui.waypoint) marks.push({ ...G.ui.waypoint, c: 0x4da3ff }); // the GPS (nav.js) notices when you arrive
      marks.push(...G.social.markers().map(m => ({ ...m, c: 0xff5fa8 })));
    }
    let b = 0;
    for (const m of marks) {
      if (b >= this.beams.length) break;
      const beam = this.beams[b++]; beam.visible = true; beam.material.color.setHex(m.c);
      beam.position.set(m.x, G.world.heightAt(m.x, m.z), m.z);
      const d = Math.hypot(m.x - P.x, m.z - P.z);
      beam.scale.set(Math.max(0.6, d / 160), 1, Math.max(0.6, d / 160));
      beam.material.opacity = 0.15 + 0.1 * Math.sin(t * 3);
    }
    for (; b < this.beams.length; b++) this.beams[b].visible = false;
  }
}
