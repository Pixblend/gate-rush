"""Offline regression checks. Run after build.py with Playwright and CHROME set."""
from pathlib import Path
import os, json
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page = browser.new_page(offline=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.add_init_script("""const raf=requestAnimationFrame.bind(window);
        window.requestAnimationFrame=f=>f.name==='frame'?(window.tick=f,1):raf(f)""")
    page.goto((Path(__file__).resolve().parents[1]/'index.html').as_uri())
    page.wait_for_function('!!window.GateRush',timeout=90000)
    page.evaluate("""()=>{
      const {AirportAssets:A,CollectionView:V,WORLD,Build,Menu,renderer}=GateRush;
      const check=(v,m)=>{if(!v)throw Error(m)};
      check(Object.keys(A.labels).length===90,'library');
      const unitCheck=(object)=>{
        const {x,y,z}=object.scale;
        check(Math.abs(x-y)<1e-6&&Math.abs(z-y)<1e-6,object.name+' scale');
      };
      for(const name of ['T1_hall','T1_cityHall','AT04_body','AT04_crown'])
        unitCheck(WORLD.root.getObjectByName(name));
      check(WORLD.towerSeats.every(s=>Math.abs(s.y-WORLD.lift.top-.2)<1e-6),'tower floor');
      const oldExposure=renderer.toneMappingExposure;
      V.enter();V.draw();
      const f=renderer.info.render.frame;
      for(let i=0;i<8;i++) V.draw();
      check(f===renderer.info.render.frame,'idle collection redraw');
      check(V.active&&document.querySelector('#modelLibrary select').length===90,'gallery');
      document.querySelector('#modelLibrary [data-action="open"]').click(); V.draw();
      V.show('VE09');V.draw();V.close();check(!V.active && renderer.toneMappingExposure===oldExposure,'gallery return');
      for(const b of WORLD.bridges){
        const z=b.cab.position.z;
        b.ext=1;WORLD.layoutBridge(b);
        check(Math.abs(b.seal.position.z-b.doorZ)<1e-6&&b.tunnel.scale.z>0,'gate seal');
        b.ext=0;WORLD.layoutBridge(b);check(b.cab.position.z>b.doorZ,'retract');
      }
      for(const item of ['security','checkin','infodesk','plant','trash','bench']){
        let count=0;Build.getGhost(item).traverse(p=>{if(p.isMesh&&p.geometry.getAttribute('surfaceData'))count++});
        check(count>0,item+' Blender ghost');
      }
      check(WORLD.bridges.length===5&&A.placed.size===90,'airport coverage');
      // Sandbox: pose, chevauchement refusé, rangée, gomme, annulation ; la partie et sa sauvegarde ne bougent pas
      const S=GateRush.Sandbox, gameSave=localStorage.getItem('gateRush.save.v2'), exp=renderer.toneMappingExposure;
      S.enter();check(S.active,'sandbox open');
      check(S.placeAt('PI10',0,0,0)&&!S.placeAt('PI10',1,1,0),'sandbox overlap');
      check(S.placeAt('MO01',0,0,0),'sandbox object on slab');
      const n=S.items.length;S.undo();check(S.items.length===n-1,'sandbox undo');
      S.frame(0.05,0);S.close();check(!S.active&&renderer.toneMappingExposure===exp&&localStorage.getItem('gateRush.save.v2')===gameSave,'sandbox leaves the game alone');
    }""")
    print('90 asset references, collection, sandbox, cutaway, bridge seals and ghosts OK',flush=True)
    # Le bac à sable doit être piloté par la boucle d'images du jeu (window.tick = la fonction frame de main.js), pas seulement
    # par un appel direct : les vignettes se peignent et le rendu vise la scène du bac à sable, pas l'aéroport.
    drawn=page.evaluate("""()=>{const G=GateRush,R=G.renderer,orig=R.render.bind(R),seen=new Set();
      G.Menu.open();G.Sandbox.enter();R.render=(sc,c)=>{seen.add(sc);return orig(sc,c);};
      let t=performance.now();for(let i=0;i<40;i++)window.tick(t+=50);R.render=orig;
      const c=document.querySelector('#sandbox .sbx-tile:not([hidden]) canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,v=new Set();
      for(let i=0;i<d.length;i+=97)v.add(d[i]);G.Sandbox.close();
      return {thumb:v.size>4,ownScene:seen.size>0&&!seen.has(G.scene)};}""")
    assert drawn['thumb'] and drawn['ownScene'], 'sandbox is not driven by the frame loop: %s' % drawn
    print('Sandbox runs in the frame loop (thumbnails painted, own scene drawn)',flush=True)
    import sys; sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'tools'))
    from export_layout import dump
    layout=json.loads((Path(__file__).resolve().parents[1]/'layout.json').read_text()); layout.pop('Comment')
    assert dump(page)==layout, 'layout.json and the 3D world disagree: run tools/export_layout.py'
    print('layout.json matches the 3D world',flush=True)
    for version in ('0.10','0.11'):
        old=json.loads(Path(__file__).with_name(f"alpha-{version}-save.json").read_text())
        loaded=page.evaluate("d=>{GateRush.SaveGame.restore(d);return GateRush.SaveGame.serialize()}",old)
        for k in ['items','eco','scenario','sim','staff']:
            assert old[k]==loaded[k],k
        print(f'Alpha {version}.0 save imported', flush=True)
    v2=json.loads(Path(__file__).with_name('save-v2.json').read_text())
    loaded=page.evaluate("d=>{GateRush.SaveGame.restore(d);const s=GateRush.SaveGame.serialize();return [s,GateRush.Sim.seed,GateRush.SimRNG.s]}",v2)
    for k in ['items','eco','scenario','sim','staff']:
        assert v2[k]==loaded[0][k],k
    assert loaded[0]['v']==2 and loaded[1]==v2['seed'] and loaded[2]==v2['rng'], 'v2 seed and rng'
    old=json.loads(Path(__file__).with_name('alpha-0.11-save.json').read_text())
    migrated=page.evaluate("""d=>{ localStorage.removeItem('gateRush.save.v2'); localStorage.setItem('gateRush.save.v1', JSON.stringify(d));
      const sv=GateRush.SaveGame.stored(); GateRush.SaveGame.restore(sv); GateRush.SaveGame.autosave();
      return [sv.v, JSON.parse(localStorage.getItem('gateRush.save.v2')).v, !!localStorage.getItem('gateRush.save.v1')]; }""", old)
    assert migrated==[1,2,True], migrated
    print('Save v2 fixture restored; v1 save migrated to v2 (v1 kept)', flush=True)
    for tier in ['low','high']:
        for mode in ['standard','tutorial']:
            print(tier, mode, page.evaluate("""([tier,mode])=>{
              const {Menu,State,Sim,Scenario,SaveGame,PERF,Build,Grid,Eco,CATALOG,Undo,Staff,renderer,composer}=GateRush;
              const check=(v,msg)=>{if(!v)throw Error(msg)};
              PERF.apply(tier); Menu.start(mode); if (Scenario.def.EmptyTerminal) Sim.starterLayout();   // Normal démarre vide : on pose l'aménagement classique pour jouer
              const key=key=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
              key(' ');check(!State.speed,'pause');key('1');check(State.speed===1,'resume');
              if(mode==='tutorial'){
                if(!State.cutaway)key('t');Scenario.tutorialCheck();check(Scenario.step===1,'open hall');
                let cash=Eco.money, count=Grid.items.size;
                const desk=()=>Build.buildNow('checkin',3,5,0);
                check(desk()&&Eco.money===cash-CATALOG.checkin.Cost,'purchase');
                check(!Grid.place('checkin',3,5,0),'overlap');
                Undo.run();check(Grid.items.size===count&&Eco.money===cash,'undo');
                desk();Scenario.tutorialCheck();check(Scenario.step===2,'desk tutorial');
                Build.buildNow('security',7,3,0);
              }
              const d=SaveGame.serialize();SaveGame.restore(JSON.parse(JSON.stringify(d)));
              const restored=SaveGame.serialize();
              check(d.v===SaveGame.VERSION&&restored.items.length===d.items.length&&restored.staff.length===d.staff.length&&restored.eco.money===d.eco.money,'restore');
              const r=renderer.render,c=composer.render;
              try {
                renderer.render=composer.render=()=>{};
                let now=window.testTime||performance.now();
                const phases=new Set();
                for(let i=0;i<6000;i++){
                  tick(now+=50);
                  const occupied=new Set();
                  for(const plane of Sim.planes) {
                    phases.add(plane.phase);
                    for(const lock of GateRush.Traffic.agents.get(plane.agent).held){
                      if(lock!=='RWY_ARR'&&lock!=='RWY_DEP')continue;
                      check(!occupied.has(lock),'runway exclusivity');occupied.add(lock);
                    }
                  }
                }
                if(mode==='standard')for(const phase of ['approach','rollout','parked','pushback','takeoff'])check(phases.has(phase),phase);
                window.testTime=now;
              }finally{renderer.render=r;composer.render=c}
              check(Number.isFinite(Eco.money)&&Sim.time>0,'simulation');
              check(Sim.planes.every(p=>Number.isFinite(p.mesh.position.x)),'aircraft');
              if(mode==='standard')check(Sim.stats.boarded>0,'boarding');
              return [Sim.time,Sim.stats.boarded,Sim.stats.flights,Eco.money];
            }""",[tier,mode]),flush=True)
    same = page.evaluate("""()=>{
      const G=GateRush, r=G.renderer.render, c=G.composer.render;
      G.renderer.render=G.composer.render=()=>{};
      const run=()=>{G.SimRNG.fixed=7; G.Menu.start('standard'); G.Sim.starterLayout(); let now=window.testTime||performance.now();
        for(let i=0;i<3000;i++) tick(now+=50); window.testTime=now;
        return JSON.stringify([G.Sim.stats, Math.round(G.Eco.money), G.Sim.passengers.map(p=>[p.state, p.mesh.position.x.toFixed(3), p.mesh.position.z.toFixed(3)])]);};
      try { return run()===run(); } finally { G.SimRNG.fixed=null; G.renderer.render=r; G.composer.render=c; }
    }""")
    assert same, 'same seed and steps must give the same game'
    fps = page.evaluate("""()=>{   // pas fixes : 20 ou 60 images par seconde donnent la même partie
      const G=GateRush, r=G.renderer.render, c=G.composer.render; G.renderer.render=G.composer.render=()=>{};
      const run=ms=>{G.SimRNG.fixed=11; G.Menu.start('standard'); G.Sim.starterLayout(); let now=window.testTime||performance.now();
        for(let t=0;t<120000;t+=ms) tick(now+=ms); window.testTime=now;
        return JSON.stringify([G.Clock.steps>0, G.Sim.stats, Math.round(G.Eco.money), G.Sim.passengers.map(p=>[p.state, p.body.position.x.toFixed(3), p.body.position.z.toFixed(3)])]);};
      try { const a=run(50), b=run(1000/60); return a===b || [a.slice(0,300), b.slice(0,300)]; } finally { G.SimRNG.fixed=null; G.renderer.render=r; G.composer.render=c; }
    }""")
    assert fps is True, fps
    print('Same game at 20 and 60 frames per second (fixed step)',flush=True)
    print('Seeded simulation is reproducible',flush=True)
    import subprocess
    node = json.loads(subprocess.run(['node', '-e', "import('./tests/node_sim.mjs').then(m=>console.log(JSON.stringify(m.play('standard',7,150))))"],
        cwd=Path(__file__).resolve().parents[1], capture_output=True, text=True, check=True).stdout)
    web = page.evaluate("""()=>{ const G=GateRush; G.SimRNG.fixed=7; G.Menu.start('standard'); G.Sim.starterLayout(); G.SimRNG.fixed=null;
      const step=h=>{ if (G.Sim.halted) return; G.Views.snapshot(); G.Sim.update(h); G.Events.update(h); G.Scenario.update(h); G.Story.update(h); };
      for (let t=0; t<150; t+=0.05) G.Clock.advance(0.05, 1, step);
      return { mode:'standard', seed:7, steps:G.Clock.steps, time:+G.Sim.time.toFixed(3), stats:G.Sim.stats, money:Math.round(G.Eco.money), crises:G.Crises.handled+G.Crises.failed,
        passengers:G.Sim.passengers.map(p=>[p.state, p.body.position.x.toFixed(3), p.body.position.z.toFixed(3)]) }; }""")
    web['steps'] = node['steps']   # compteur global de la page (parties précédentes)
    assert web == node, ('browser and Node disagree', web, node)
    print('Node core and browser play the same game',flush=True)
    modes = page.evaluate("""()=>{
      const G=GateRush, out={}; G.renderer.render=G.composer.render=()=>{}; G.State.unlocked=true;
      let now=window.testTime||performance.now();
      for (const mode of ['aliens','zombies','storm','express']) {
        G.Menu.start(mode); if (G.Scenario.def.EmptyTerminal) G.Sim.starterLayout(); let zombies=0, ufo=0, storm=0;
        for(let i=0;i<4000;i++){ tick(now+=50);
          zombies=Math.max(zombies,G.Events.zombies.length); storm=Math.max(storm,G.Events.storm.w);
          if(G.Events.ufo){ ufo++; if(i%60===0) G.Events.modules.get('ufo').hit(); }
          if(i%300===0) for(const z of G.Events.zombies) if(z.rise>=1&&!z.dead) G.Events.modules.get('zombies').bonk(z);
        }
        out[mode]={zombies, ufo, storm:+storm.toFixed(2), boarded:G.Sim.stats.boarded, evacuated:G.Sim.stats.evacuated, repelled:G.Sim.stats.ufoRepelled};
      }
      window.testTime=now; return out; }""")
    assert modes['zombies']['zombies']>0 and modes['zombies']['evacuated']>0, modes
    assert modes['aliens']['ufo']>0 and modes['aliens']['repelled']>0, modes
    assert modes['storm']['storm']>0.9 and all(m['boarded']>0 for m in modes.values()), modes
    print('Event modes', modes, flush=True)
    meshless = page.evaluate("""()=>{
      const G=GateRush; G.renderer.render=G.composer.render=()=>{};
      G.Menu.start('standard'); G.Sim.starterLayout(); let now=window.testTime||performance.now();
      for(let i=0;i<600;i++) tick(now+=50);
      G.Views.update(0,1);   // fin d'interpolation : les vues doivent coïncider avec les corps
      const same=a=>a.mesh.position.x===a.body.position.x&&a.mesh.position.z===a.body.position.z;
      if(!G.Sim.passengers.filter(p=>!p.dead&&p.state!=='abducted').every(same)||!G.Staff.list.every(same)) return 'views out of sync';
      // Sans vues (serveur, tests Node) : passagers, voitures et personnel tournent sans mesh
      G.Bus.handlers.delete('agent:spawn'); G.Bus.handlers.delete('agent:despawn'); G.Views.update=()=>{};
      G.Staff.hire('staff_janitor'); G.Staff.hire('staff_baggage');
      const b0=G.Sim.stats.boarded; for(let i=0;i<3000;i++) tick(now+=50); window.testTime=now;
      return G.Sim.stats.boarded>b0&&G.Sim.passengers.some(p=>!p.mesh)&&G.Staff.list.some(s=>!s.mesh) ? 'ok' : 'stalled without views';
    }""")
    assert meshless=='ok', meshless
    print('Agents run without meshes; views stay in sync',flush=True)
    assert not errors,errors
    print('Offline browser regression passed',flush=True)
    browser.close()
