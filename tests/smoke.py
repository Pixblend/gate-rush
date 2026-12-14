"""Offline regression checks. Run after build.py with Playwright and CHROME set."""
from pathlib import Path
import os, json
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page = browser.new_page(offline=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""const raf=requestAnimationFrame.bind(window);
        window.requestAnimationFrame=f=>f.name==='frame'?(window.tick=f,1):raf(f)""")
    page.goto((Path(__file__).resolve().parents[1]/'index.html').as_uri())
    page.wait_for_function('!!window.GateRush')
    old=json.loads(Path(__file__).with_name("alpha-0.10-save.json").read_text())
    loaded=page.evaluate("d=>{GateRush.SaveGame.restore(d);return GateRush.SaveGame.serialize()}",old)
    for k in ['items','eco','scenario','sim','staff']:
        assert old[k]==loaded[k],k
    print('Alpha 0.10.0 save imported', flush=True)
    for tier in ['low','high']:
        for mode in ['standard','tutorial']:
            print(tier, mode, page.evaluate("""([tier,mode])=>{
              const {Menu,State,Sim,Scenario,SaveGame,PERF,Build,Grid,Eco,CATALOG,Undo,Staff,renderer,composer}=GateRush;
              const check=(v,msg)=>{if(!v)throw Error(msg)};
              PERF.apply(tier); Menu.start(mode);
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
              check(d.v===1&&restored.items.length===d.items.length&&restored.staff.length===d.staff.length&&restored.eco.money===d.eco.money,'restore');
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
    assert not errors,errors
    browser.close()
