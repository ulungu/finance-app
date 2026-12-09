// Icon generator. Run from a folder with @resvg/resvg-js installed: node generate.js c <assetsDir> <thisDir>
// node generate.js <a|b|c> <assetsDir> <srcDir>
const fs=require('fs'),path=require('path'); const {Resvg}=require('@resvg/resvg-js'); const C=require('./concepts');
const [k,out,src]=process.argv.slice(2); const c=C[k];
const wrap=(body)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${body}</svg>`;
const files={
  'icon': wrap(`<rect width="1024" height="1024" fill="${c.bg}"/><g transform="translate(512 512) scale(1.25) translate(-512 -512)">${c.fg}</g>`),
  'android-icon-foreground': wrap(c.fg),
  'android-icon-background': wrap(`<rect width="1024" height="1024" fill="${c.bg}"/>`),
  'android-icon-monochrome': wrap(c.mono),
  'splash-icon': wrap(`<clipPath id="m"><circle cx="512" cy="512" r="512"/></clipPath><g clip-path="url(#m)"><rect width="1024" height="1024" fill="${c.bg}"/>${c.fg}</g>`),
  'favicon': wrap(`<clipPath id="m"><rect width="1024" height="1024" rx="230"/></clipPath><g clip-path="url(#m)"><rect width="1024" height="1024" fill="${c.bg}"/><g transform="translate(512 512) scale(1.4) translate(-512 -512)">${c.fg}</g></g>`),
};
fs.mkdirSync(src,{recursive:true});
for(const [n,svg] of Object.entries(files)){
  fs.writeFileSync(path.join(src,n+'.svg'),svg);
  fs.writeFileSync(path.join(out,n+'.png'),new Resvg(svg,{fitTo:{mode:'width',value:n==='favicon'?48:1024}}).render().asPng());
}
console.log('bg',c.bg);
