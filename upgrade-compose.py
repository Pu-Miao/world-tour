"""In-place upgrade for the original World Tour Compose deployment on Linux."""
import argparse
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import zipfile

BASE = "node:24-bookworm-slim"
CODE = ("game.js", "server.js", "public")
PROBE = """fetch('http://127.0.0.1:3080/api',{
method:'POST',headers:{'content-type':'application/json'},body:'{"op":"state","init":true}'
}).then(r=>r.json()).then(({maps})=>{
 for(const name of ['classic','global']){
  const t=maps[name].tiles
  if(name==='global'&&maps[name].roads?.length!==68)throw Error('missing island routes')
  if(t.find(c=>c.name==='中国').rents.join(',')!=='1080,1800,2340,3042,3955' ||
     t.find(c=>c.name==='中国').costs.join(',')!=='3600,1800,2340,3042,3955' ||
     t.find(c=>c.name==='中国').bonus!==50 || t.find(c=>c.name==='美国').bonus!==30 ||
     t.find(c=>c.name==='韩国').discountOwner==null)throw Error('release check failed')
 }
 return Promise.all(['app.js','table-online.js','tabletop-ui.js'].map(path=>fetch('http://127.0.0.1:3080/'+path).then(r=>r.text()))).then(([js,table,tiles])=>{
  if(!js.includes('switchTable')||!table.includes('renderOnline')||!table.includes('取消托管')||!js.includes('manageButton'))throw Error('online tables unavailable')
  if(!tiles.includes('const circles=')||js.includes('boardScene'))throw Error('tile display unavailable')
  if(!js.includes('startVote')||!js.includes('editRounds')||!js.includes('me.debtLimit')||!js.includes('业主服刑中')||!js.includes('服刑剩'))throw Error('round settings unavailable')
 })
}).catch(()=>process.exit(1))"""

def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def docker(*args, capture=False):
    result = subprocess.run(['docker', *args], check=True, text=True,
                            stdout=subprocess.PIPE if capture else None)
    return result.stdout.strip() if capture else ''

def query(*args):
    return docker(*args, capture=True)

def inspect(cid):
    return json.loads(query('inspect',cid))[0]

def volume(container):
    matches=[m for m in container['Mounts'] if m['Destination']=='/data' and m['Type']=='volume']
    require(len(matches)==1 and matches[0]['RW'], '需要原版可写 /data 命名卷，请检查部署方式。')
    return matches[0]['Name']

def unpack(archive, dest):
    with zipfile.ZipFile(archive) as z:
        for item in z.infolist():
            path=Path(item.filename)
            if path.parts[0] in (*CODE, 'tables.js','expedition.js','fishing.js','event-writer.js', 'Dockerfile', 'test.js', 'README.md', '.dockerignore'):
                require(not path.is_absolute() and '..' not in path.parts,'压缩包路径有误')
                z.extract(item,dest)
    for file in ['.dockerignore','README.md','Dockerfile','tables.js','expedition.js','fishing.js','event-writer.js','game.js','server.js','public/countries.json','public/islands.json','public/islands.png','public/islands.css','public/index.html','test.js']:
        require((dest/file).is_file(),'升级包缺少 '+file)
    require(len(list((dest/'public/flags').glob('*.svg')))==51,'国旗资源不完整')

def check_db(db):
    require(db.is_file() and db.stat().st_size>0,'数据库备份缺失')
    conn=sqlite3.connect(db.as_uri()+'?mode=ro',uri=True)
    try:
        require(conn.execute('PRAGMA quick_check').fetchone()==('ok',),'SQLite 备份检查失败')
        return tuple(conn.execute('SELECT count(*) FROM '+table).fetchone()[0] for table in ('users','rooms'))
    finally:
        conn.close()

def get_id(project):
    ids=query('compose','-p',project,'ps','-q','game').splitlines()
    require(len(ids)==1,'未找到唯一运行中的 game 容器。请在原 compose.yaml 所在目录执行。')
    return ids[0]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply',action='store_true',help='执行升级，默认只检查')
    parser.add_argument('--check',action='store_true',help='只检查')
    args=parser.parse_args()
    require(not (args.check and args.apply),'请选择 --check 或 --apply')
    root=Path.cwd()
    require(sys.version_info>=(3,8),'需要 Python 3.8 或以上版本')
    require((root/'compose.yaml').is_file(),'请进入原 compose.yaml 所在的目录。')
    cfg=json.loads(query('compose','config','--format','json'))
    project=cfg['name']
    require(Path(sys.argv[0]).is_file(),'未找到升级包')
    service=cfg['services']['game']
    cid=get_id(project)
    old=inspect(cid)
    labels=old['Config']['Labels']
    require(labels['com.docker.compose.project']==project and
            Path(labels['com.docker.compose.project.working_dir']).resolve()==root,
            '当前目录与正在运行的 Compose 项目目录不同，请先核实。')
    vol=volume(old)
    require(cfg['volumes']['game_data']['name']==vol and
            any(m.get('source')=='game_data' and m['target']=='/data' for m in service['volumes']),
            'Compose 目标卷与现有存档卷不一致。')
    require('DATA_DIR=/data' in old['Config']['Env'] and len(old['Mounts'])==1,'非原版数据挂载，请先核实。')
    image=old['Config']['Image']
    require(image.split(':')[0] in (project+'-game',project+'_game') and service.get('image',image)==image,
            '自定义镜像部署，请核对 game 服务。')
    require(Path(service['build']['context']).resolve()==root,'构建目录不匹配。')
    print('项目',project,' 目录',root,' 镜像',image,' 数据卷',vol,flush=True)
    try:
        query('image','inspect','--format','{{.Id}}',BASE)
    except subprocess.CalledProcessError:
        raise RuntimeError('本地缺少 '+BASE+'，请先用 docker load 导入对应架构的 Node 离线包。')
    docker('exec',cid,'test','-s','/data/bay.db')
    with tempfile.TemporaryDirectory(prefix='world-release-') as td:
        stage=Path(td)
        unpack(Path(sys.argv[0]),stage)
        for f in (*CODE,'tables.js','expedition.js','fishing.js','event-writer.js','Dockerfile','.dockerignore','test.js','README.md'):
            require(not (root/f).is_symlink(),'发现符号链接，停止更新 '+f)
        for f in CODE:
            require((root/f).exists(),'当前目录缺少原文件 '+f)
        for f in (stage/'public').rglob('*'):
            require(not (root/f.relative_to(stage)).is_symlink(),'发现符号链接 '+str(f))
        if not args.apply:
            print('检查通过。尚未更改服务。')
            return
        stamp=time.strftime('%Y%m%d-%H%M%S')
        candidate='world-tour-candidate:'+stamp
        rollback='world-tour-rollback:'+stamp
        # Build outside the original directory so secrets, tar files and unrelated projects stay out.
        docker('build','--pull=false','-t',candidate,str(stage))
        docker('run','--rm','--network','none','--entrypoint','node',candidate,'-e',
               "require('node:sqlite');require('./game');require('./tables');require('./expedition');require('./fishing');require('node:vm').compileFunction(require('node:fs').readFileSync('server.js','utf8'))")
        new_id=query('image','inspect','--format','{{.Id}}',candidate)
        backup=Path.home()/'world-tour-backups'/stamp
        backup.mkdir(parents=True,mode=0o700)
        print('备份目录',backup,' 旧镜像',rollback,flush=True)
        docker('image','tag',old['Image'],rollback)
        files=[*CODE,'tables.js','expedition.js','fishing.js','event-writer.js','Dockerfile','.dockerignore','test.js','README.md']
        for f in files:
            src=root/f
            if src.is_dir():
                shutil.copytree(src,backup/f,symlinks=True)
            elif src.is_file():
                shutil.copy2(src,backup/f)
        require(get_id(project)==cid,'预检后 game 容器发生变化，停止操作。')
        compose=['compose','-p',project]
        up=[*compose,'up','-d','--no-deps','--no-build','--pull','never','--force-recreate','game']
        updated=False
        try:
            docker(*compose,'stop','game')
            (backup/'data').mkdir(mode=0o700)
            docker('cp',cid+':/data/.',str(backup/'data'))
            users,rooms=check_db(backup/'data/bay.db')
            print('数据库备份校验通过。账号',users,'房间',rooms,flush=True)
            updated=True
            for f in ['game.js','server.js','tables.js','expedition.js','fishing.js','event-writer.js','test.js','README.md','Dockerfile','.dockerignore']:
                shutil.copy2(stage/f,root/f)
            shutil.copytree(stage/'public',root/'public',dirs_exist_ok=True)
            docker('image','tag',candidate,image)
            docker(*up)
            current=get_id(project)
            now=inspect(current)
            require(now['Image']==new_id and volume(now)==vol,'启动镜像或存档卷不匹配。')
            for _ in range(12):
                time.sleep(1)
                if subprocess.run(['docker','exec',current,'node','-e',PROBE],capture_output=True,timeout=8).returncode==0:
                    print('升级成功。两张地图的接口及新规则已验证，数据卷',vol,flush=True)
                    return
            raise RuntimeError('新版游戏没有通过接口检查。')
        except (Exception,KeyboardInterrupt):
            print('升级失败，尝试恢复原 game 服务。备份位于',backup,flush=True)
            if updated:
                docker('image','tag',rollback,image)
                docker(*up)
                for f in files:
                    if (backup/f).is_file():
                        shutil.copy2(backup/f,root/f)
                    elif (backup/f).is_dir():
                        shutil.copytree(backup/f,root/f,dirs_exist_ok=True,symlinks=True)
            else:
                docker(*compose,'start','game')
            print('已请求启动旧版本。未覆盖数据库，检查 docker compose ps 和日志。')
            raise

if __name__=='__main__':
    try:
        main()
    except Exception as error:
        print('升级未完成：',error,file=sys.stderr)
        sys.exit(1)
