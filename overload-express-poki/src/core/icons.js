const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, exp: _ex } = Math;
// 纯 Canvas2D 矢量图标库：全面替代系统 Emoji，确保安卓/iOS/开发者工具千机一面、绝不出现豆腐块或错位！

function _s0(c){c.stroke();}
function _fr(c,x,y,w,h){c.fillRect(x,y,w,h);}
function _cp(c){c.closePath();}
function _ar(c,x,y,r,a,b){c.arc(x,y,r,a,b);}
function _sv(c){c.save();}
function _r(c){c.restore();}
function _tr(c,x,y){c.translate(x,y);}
function _f0(c){c.fill();}
function _bp(c){c.beginPath();}
function _mt(c,x,y){c.moveTo(x,y);}
function _lt(c,x,y){c.lineTo(x,y);}
function _qc(c,a,b,d,e){c.quadraticCurveTo(a,b,d,e);}
function _fs(c,v){c.fillStyle=v;}
function _ss(c,v){c.strokeStyle=v;}
function _lw(c,v){c.lineWidth=v;}
export function drawIcon(ctx, name, cx, cy, size = 18, color = '#FFFFFF') {
  _sv(ctx);
  _tr(ctx,cx, cy);
  const s = size / 20;
  ctx.scale(s, s);
  _ss(ctx,color);
  _fs(ctx,color);
  _lw(ctx,2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (name) {
    case 'clock': {
      _bp(ctx); _ar(ctx, 0, 1, 7, 0, 2 * _PI); _s0(ctx);
      _bp(ctx); _mt(ctx, -2, -9); _lt(ctx, 2, -9);
      _mt(ctx, 0, 1); _lt(ctx, 0, -3); _mt(ctx, 0, 1); _lt(ctx, 3, 2); _s0(ctx);
      break;
    }
    case 'mail': {
      _bp(ctx); ctx.rect(-8, -5, 16, 11); _s0(ctx);
      _bp(ctx); _mt(ctx, -8, -5); _lt(ctx, 0, 1); _lt(ctx, 8, -5); _s0(ctx);
      break;
    }
    case 'train': {
      _bp(ctx);
      ctx.roundRect ? ctx.roundRect(-8, -7, 16, 12, 3) : ctx.rect(-8, -7, 16, 12);
      _f0(ctx);
      _fs(ctx,'#0F172A');
      _fr(ctx,-5, -4, 4, 4);
      _fr(ctx,1, -4, 4, 4);
      _fs(ctx,color);
      _fr(ctx,3, -10, 3, 3);
      _bp(ctx);
      _ar(ctx,-4.5, 7, 2.2, 0, _PI * 2);
      _ar(ctx,4.5, 7, 2.2, 0, _PI * 2);
      _f0(ctx);
      break;
    }
    case 'vehicle': {
      _bp(ctx);
      _mt(ctx, -9, 2); _lt(ctx, -9, -1); _lt(ctx, -5, -2); _lt(ctx, -3, -6);
      _lt(ctx, 4, -6); _lt(ctx, 7, -2); _lt(ctx, 9, -1); _lt(ctx, 9, 2); _cp(ctx);
      _f0(ctx);
      _bp(ctx);
      _ar(ctx, -5, 5, 2.1, 0, _PI * 2); _f0(ctx);
      _bp(ctx);
      _ar(ctx, 5, 5, 2.1, 0, _PI * 2); _f0(ctx);
      break;
    }
    case 'sound': {
      _bp(ctx);
      _mt(ctx,-8, -3); _lt(ctx,-4, -3); _lt(ctx,1, -7);
      _lt(ctx,1, 7); _lt(ctx,-4, 3); _lt(ctx,-8, 3); _cp(ctx);
      _f0(ctx);
      _bp(ctx); _ar(ctx,2, 0, 4.5, -0.7, 0.7); _s0(ctx);
      _bp(ctx); _ar(ctx,2, 0, 7.8, -0.7, 0.7); _s0(ctx);
      break;
    }
    case 'mute': {
      _bp(ctx);
      _mt(ctx,-8, -3); _lt(ctx,-4, -3); _lt(ctx,1, -7);
      _lt(ctx,1, 7); _lt(ctx,-4, 3); _lt(ctx,-8, 3); _cp(ctx);
      _f0(ctx);
      _bp(ctx);
      _mt(ctx,4, -3.5); _lt(ctx,9, 3.5);
      _mt(ctx,9, -3.5); _lt(ctx,4, 3.5);
      _s0(ctx);
      break;
    }
    case 'reset': {
      _bp(ctx);
      _ar(ctx,0, 0, 6.8, -2.2, 2.6);
      _s0(ctx);
      _bp(ctx);
      _mt(ctx,-5.5, -6.5); _lt(ctx,-6.5, -2); _lt(ctx,-1.8, -2.8);
      _s0(ctx);
      break;
    }
    case 'undo': {
      _bp(ctx);
      _mt(ctx,-7, -1); _lt(ctx,2, -1);
      _ar(ctx,2, 3, 4, -_PI / 2, _PI / 2);
      _lt(ctx,-3, 7);
      _s0(ctx);
      _bp(ctx);
      _mt(ctx,-3.5, -4.5); _lt(ctx,-7.5, -1); _lt(ctx,-3.5, 2.5);
      _s0(ctx);
      break;
    }
    case 'videoAd': {
      ctx.strokeRect(-9, -6.5, 18, 13);
      _bp(ctx);
      _mt(ctx,-2, -3.2); _lt(ctx,4.2, 0); _lt(ctx,-2, 3.2); _cp(ctx);
      _f0(ctx);
      break;
    }
    case 'camera': {
      _fr(ctx,-9, -5.5, 12.5, 11);
      _bp(ctx);
      _mt(ctx,3.5, -2.5); _lt(ctx,9, -5.5); _lt(ctx,9, 5.5); _lt(ctx,3.5, 2.5); _cp(ctx);
      _f0(ctx);
      break;
    }
    case 'gift': {
      ctx.strokeRect(-7.5, -2.5, 15, 10);
      _fr(ctx,-8.5, -5.5, 17, 3.2);
      _bp(ctx);
      _mt(ctx,0, -5.5); _lt(ctx,0, 7.5);
      _s0(ctx);
      _bp(ctx);
      _ar(ctx,-2.6, -7.2, 2.2, 0, _PI * 2);
      _ar(ctx,2.6, -7.2, 2.2, 0, _PI * 2);
      _s0(ctx);
      break;
    }
    case 'trophy': {
      _bp(ctx);
      _mt(ctx,-5.5, -7); _lt(ctx,5.5, -7); _lt(ctx,4, 0.5);
      _qc(ctx,0, 3.5, -4, 0.5); _cp(ctx);
      _f0(ctx);
      _bp(ctx);
      _mt(ctx,-5.5, -5); _qc(ctx,-9, -4, -7.5, -0.5); _lt(ctx,-4.5, -0.5);
      _mt(ctx,5.5, -5); _qc(ctx,9, -4, 7.5, -0.5); _lt(ctx,4.5, -0.5);
      _mt(ctx,0, 2); _lt(ctx,0, 6.5);
      _mt(ctx,-4.5, 7); _lt(ctx,4.5, 7);
      _s0(ctx);
      break;
    }
    case 'wrench': {
      _bp(ctx);
      _mt(ctx,-6, 6); _lt(ctx,2.5, -2.5);
      _s0(ctx);
      _bp(ctx);
      _ar(ctx,5, -5, 3.8, 0.7, 5.2);
      _s0(ctx);
      break;
    }
    case 'calendar': {
      ctx.strokeRect(-7.5, -6, 15, 13.5);
      _bp(ctx);
      _mt(ctx,-7.5, -1.5); _lt(ctx,7.5, -1.5);
      _mt(ctx,-3.5, -8.5); _lt(ctx,-3.5, -4.5);
      _mt(ctx,3.5, -8.5); _lt(ctx,3.5, -4.5);
      _s0(ctx);
      _fr(ctx,-3, 1.2, 6, 4);
      break;
    }
    case 'infinity': {
      _bp(ctx);
      _ar(ctx,-4.2, 0, 3.8, 0, _PI * 2);
      _s0(ctx);
      _bp(ctx);
      _ar(ctx,4.2, 0, 3.8, 0, _PI * 2);
      _s0(ctx);
      break;
    }
    case 'lock': {
      _fr(ctx,-6, -1, 12, 8.5);
      _bp(ctx);
      _ar(ctx,0, -1, 4, _PI, 0);
      _s0(ctx);
      break;
    }
    case 'check': {
      _bp(ctx);
      _mt(ctx,-6.5, 0.5); _lt(ctx,-2, 5.5); _lt(ctx,7, -5);
      _s0(ctx);
      break;
    }
    case 'ticket': {
      _bp(ctx);
      _mt(ctx,-8.5, -5); _lt(ctx,8.5, -5); _lt(ctx,8.5, -1.5);
      _ar(ctx,8.5, 0, 1.8, -_PI / 2, _PI / 2, true);
      _lt(ctx,8.5, 5); _lt(ctx,-8.5, 5); _lt(ctx,-8.5, 1.5);
      _ar(ctx,-8.5, 0, 1.8, _PI / 2, -_PI / 2, true);
      _cp(ctx);
      _f0(ctx);
      break;
    }
    case 'arrowLeft': {
      _bp(ctx);
      _mt(ctx,4, -6); _lt(ctx,-4.5, 0); _lt(ctx,4, 6);
      _s0(ctx);
      break;
    }
    case 'arrowRight': {
      _bp(ctx);
      _mt(ctx,-4, -6); _lt(ctx,4.5, 0); _lt(ctx,-4, 6);
      _s0(ctx);
      break;
    }
    case 'jump': {
      _bp(ctx);
      _mt(ctx, 0, 7); _lt(ctx, 0, -6);
      _mt(ctx, -6, 0); _lt(ctx, 0, -6); _lt(ctx, 6, 0);
      _s0(ctx);
      break;
    }
    case 'map': {
      _bp(ctx);
      _mt(ctx, -8, -5); _lt(ctx, -3, -8); _lt(ctx, 3, -5); _lt(ctx, 8, -8);
      _lt(ctx, 8, 5); _lt(ctx, 3, 8); _lt(ctx, -3, 5); _lt(ctx, -8, 8); _cp(ctx);
      _mt(ctx, -3, -8); _lt(ctx, -3, 5); _mt(ctx, 3, -5); _lt(ctx, 3, 8);
      _s0(ctx);
      break;
    }
    case 'paint': {
      _bp(ctx);
      _mt(ctx, -7, 7); _lt(ctx, 2, -2); _lt(ctx, 6, 2); _lt(ctx, -3, 9); _cp(ctx);
      _mt(ctx, 2, -2); _lt(ctx, 7, -7); _lt(ctx, 9, -5); _lt(ctx, 6, 2);
      _s0(ctx);
      break;
    }
    case 'settings': {
      _bp(ctx); _ar(ctx, 0, 0, 5.5, 0, _PI * 2);
      for (let i = 0; i < 8; i++) {
        const a = i * _PI / 4;
        _mt(ctx, Math.cos(a) * 6, Math.sin(a) * 6);
        _lt(ctx, Math.cos(a) * 9, Math.sin(a) * 9);
      }
      _s0(ctx);
      break;
    }
    case 'crouch': {
      _bp(ctx);
      _mt(ctx,0, -7.5); _lt(ctx,0, 3.5);
      _mt(ctx,-5.5, -1); _lt(ctx,0, 4.5); _lt(ctx,5.5, -1);
      _mt(ctx,-7, 7.5); _lt(ctx,7, 7.5);
      _s0(ctx);
      break;
    }
    case 'chevronDown': {
      _bp(ctx);
      _mt(ctx,-5, -2.5); _lt(ctx,0, 3.5); _lt(ctx,5, -2.5);
      _s0(ctx);
      break;
    }
    case 'bulb': {
      _bp(ctx);
      _ar(ctx,0, -2.5, 5.4, 0.75, _PI - 0.75, true);
      _lt(ctx,-2.8, 5.5); _lt(ctx,2.8, 5.5); _cp(ctx);
      _s0(ctx);
      _bp(ctx);
      _mt(ctx,-2, 8); _lt(ctx,2, 8); _s0(ctx);
      break;
    }
    case 'bolt': {
      _bp(ctx);
      _mt(ctx,1.5, -9);
      _lt(ctx,-6.5, 1);
      _lt(ctx,-0.5, 1);
      _lt(ctx,-2.2, 9);
      _lt(ctx,6.5, -1.2);
      _lt(ctx,0.4, -1.2);
      _cp(ctx);
      _f0(ctx);
      break;
    }
    case 'speaker': {
      _bp(ctx);
      _mt(ctx,-8, -2); _lt(ctx,-3, -2); _lt(ctx,4, -7);
      _lt(ctx,4, 7); _lt(ctx,-3, 2); _lt(ctx,-8, 2); _cp(ctx);
      _f0(ctx);
      _bp(ctx); _mt(ctx,6.5, -3.5); _lt(ctx,9, -5); _mt(ctx,6.5, 0); _lt(ctx,9.5, 0); _mt(ctx,6.5, 3.5); _lt(ctx,9, 5); _s0(ctx);
      break;
    }
    case 'wind': {
      _bp(ctx);
      _mt(ctx,-8, -4); _lt(ctx,4, -4); _qc(ctx,9, -4, 6, -8);
      _mt(ctx,-8, 0); _lt(ctx,8, 0);
      _mt(ctx,-6, 4); _lt(ctx,3, 4); _qc(ctx,7, 4, 5, 8);
      _s0(ctx);
      break;
    }
    case 'ice': {
      _bp(ctx);
      _mt(ctx,0, -8); _lt(ctx,0, 8);
      _mt(ctx,-7, -4); _lt(ctx,7, 4);
      _mt(ctx,-7, 4); _lt(ctx,7, -4);
      _s0(ctx);
      break;
    }
    case 'gap': {
      _bp(ctx);
      _mt(ctx,-9, -3); _lt(ctx,-4, -3); _lt(ctx,-4, 5);
      _mt(ctx,4, 5); _lt(ctx,4, -3); _lt(ctx,9, -3);
      _s0(ctx);
      break;
    }
    case 'passenger': {
      _bp(ctx);
      _ar(ctx,0, -4, 3, 0, _PI * 2);
      _f0(ctx);
      _bp(ctx);
      _mt(ctx,-6, 7); _qc(ctx,-5, 0, 0, 0); _qc(ctx,5, 0, 6, 7);
      _cp(ctx);
      _f0(ctx);
      break;
    }
    case 'skywalk': {
      _bp(ctx);
      _mt(ctx,-9, -3); _lt(ctx,9, -3);
      _mt(ctx,-6, -3); _lt(ctx,-6, 6);
      _mt(ctx,6, -3); _lt(ctx,6, 6);
      _s0(ctx);
      break;
    }
    case 'crown': {
      _bp(ctx);
      _mt(ctx,-8, -6); _lt(ctx,-3.5, -2); _lt(ctx,0, -7); _lt(ctx,3.5, -2);
      _lt(ctx,8, -6); _lt(ctx,6, 5); _lt(ctx,-6, 5); _cp(ctx);
      _s0(ctx);
      break;
    }
    case 'rough': {
      _bp(ctx);
      _mt(ctx,-9, 3); _lt(ctx,-5, -3); _lt(ctx,0, 3); _lt(ctx,5, -3); _lt(ctx,9, 3);
      _s0(ctx);
      break;
    }
    case 'star': {
      const outerR = 8.5;
      const innerR = 3.6;
      _bp(ctx);
      for (let i = 0; i < 10; i++) {
        const angle = -_PI / 2 + (i * _PI) / 5;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = _cs(angle) * r;
        const py = _sn(angle) * r;
        if (i === 0) _mt(ctx,px, py);
        else _lt(ctx,px, py);
      }
      _cp(ctx);
      _f0(ctx);
      break;
    }
    default:
      break;
  }
  _r(ctx);
}
