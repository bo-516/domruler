import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import semver from 'semver';

const help = `用法  pnpm run release [current|patch|minor|major|具体版本] [选项]

  --dry-run       仅检查、测试和预览打包内容，不修改版本或发布
  --no-git        跳过 Git 和 GitHub 操作，正式发布仍会更新版本
  --tag <名称>    npm dist-tag，默认 latest
  --otp <验证码>  npm 双重验证
  --branch <分支> 默认要求 main 分支
  --allow-dirty   允许工作区有未提交的改动
  -h, --help      显示帮助

省略版本时使用 package.json 中的当前版本。`;

function nextVersion(current, bump = 'current') {
  if (!current || semver.valid(current) !== current) throw new Error('package.json 中的版本号无效');
  if (bump === 'current') return current;
  if (['patch','minor','major'].includes(bump)) return semver.inc(current,bump);
  if (semver.valid(bump) !== bump || !semver.gt(bump,current)) {
    throw new Error(`请使用 current、patch、minor、major 或高于 ${current} 的具体版本号`);
  }
  return bump;
}

export function release(args, {cwd = join(import.meta.dirname,'..'), spawn = spawnSync} = {}) {
  const {values,positionals} = parseArgs({
    args, allowPositionals:true,
    options:{
      help:{type:'boolean',short:'h'},
      'dry-run':{type:'boolean'},
      'no-git':{type:'boolean'},
      'allow-dirty':{type:'boolean'},
      tag:{type:'string',default:'latest'},
      branch:{type:'string',default:'main'},
      otp:{type:'string'},
    },
  });
  if (values.help) return console.log(help);
  if (positionals.length > 1) throw new Error('只能指定一个版本');
  const {tag,branch,otp,'dry-run':dryRun,'no-git':noGit} = values;
  if (!tag || tag.startsWith('-') || encodeURIComponent(tag) !== tag || semver.validRange(tag)) {
    throw new Error('无效的 npm dist-tag');
  }
  if (!branch.trim() || otp === '') throw new Error('分支名和验证码不能为空');

  const readPackage = () => JSON.parse(readFileSync(join(cwd,'package.json'),'utf8'));
  const {name,version,publishConfig} = readPackage();
  const next = nextVersion(version,positionals[0]);
  const target = `${name}@${next}`;
  const registry = '--registry=' + publishConfig.registry;
  const ref = 'v' + next;
  console.log(`${dryRun ? '预演' : '发布'} ${name}  ${version} → ${next}  (${tag})  ${publishConfig.registry}`);

  function run(command, args, {capture = false, optional = false, env = process.env} = {}) {
    const result = spawn(command,args,{cwd,env,encoding:'utf8',stdio:capture ? 'pipe' : 'inherit'});
    if (optional) return result;
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`${command} ${args[0]} 失败 ${result.stderr?.trim() || ''}`);
    }
    return result.stdout?.trim();
  }
  const git = (...args) => run('git',args,{capture:true});

  if (!noGit) {
    const actual = git('branch','--show-current');
    if (actual !== branch) throw new Error(`请切换到 ${branch} 分支，当前为 ${actual || 'detached HEAD'}`);
    if (!values['allow-dirty'] && git('status','--porcelain')) {
      throw new Error('工作区有未提交的改动，请先提交、暂存到 stash 或指定 --allow-dirty');
    }
    if (!dryRun) {
      if (!git('remote').split('\n').includes('origin')) {
        throw new Error('请先配置 origin 远端，或使用 --no-git 仅发布到 npm');
      }
      if (git('tag','--list',ref) || git('ls-remote','--tags','origin','refs/tags/' + ref)) {
        throw new Error(`Git 标签 ${ref} 已存在`);
      }
    }
  }

  if (!dryRun) {
    run('npm',['whoami',registry]);
    const view = run('npm',['view',target,'version',registry],{capture:true,optional:true});
    if (view.error) throw view.error;
    if (view.status === 0) throw new Error(`${target} 已发布`);
    // Only a missing package/version permits publishing. Network and auth errors must stop here.
    if (!/\bE404\b/.test(view.stderr)) throw new Error(`无法查询 ${target}\n${view.stderr}`);
  }

  // pnpm test includes the build. Avoid repeating it through prepack and prepublishOnly.
  run('pnpm',['typecheck']);
  run('pnpm',['test']);
  run('npm',['pack','--dry-run','--ignore-scripts']);
  if (dryRun) return console.log(`预演完成，计划发布 ${target} (${tag})。未修改版本或发布。`);

  if (next !== version) {
    run('npm',['version',next,'--no-git-tag-version']);
    if (readPackage().version !== next) throw new Error('写入的版本号与发布计划不符');
  }
  try {
    run('npm',['publish','--ignore-scripts','--access','public','--tag',tag,registry],{
      env:otp ? {...process.env,npm_config_otp:otp} : process.env,
    });
  } catch (error) {
    console.error(`请先核对 npm 上的 ${target} 和本地版本。确认未发布时可用 current 重试。`);
    throw error;
  }
  console.log(`已发布 ${target} (${tag})。`);
  if (noGit) return;

  // Commit only the version file, even when --allow-dirty leaves other changes staged.
  const message = 'chore: release ' + ref;
  const refs = ['refs/tags/' + ref];
  try {
    if (next !== version) {
      run('git',['commit','--only','-m',message,'--','package.json']);
      refs.unshift('HEAD:refs/heads/' + branch);
    }
    run('git',['tag','-a',ref,'-m',message]);
    run('git',['push','--atomic','origin',...refs]);
  } catch (error) {
    console.error(`${target} 已在 npm 发布，请手动完成 Git 提交、标签及推送，勿重复发布。`);
    throw error;
  }
  const ghArgs = ['release','create',ref,'--verify-tag','--generate-notes','--title',ref];
  if (semver.prerelease(next)) ghArgs.push('--prerelease');
  if (run('gh',ghArgs,{optional:true}).status !== 0) {
    console.warn(`可手动创建 GitHub Release，运行 gh ${ghArgs.join(' ')}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    // npm can consume --dry-run itself when it appears before the argument separator.
    const args = process.argv.slice(2);
    if (process.env.npm_config_dry_run === 'true') args.unshift('--dry-run');
    release(args);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
