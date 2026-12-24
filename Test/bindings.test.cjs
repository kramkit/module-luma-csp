const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const base = path.join(__dirname, '../view/frontend');
const read = file => fs.readFileSync(path.join(base, file), 'utf8');
const bindingSource = read('web/js/bindings.js');
function loadBindings() {
  const ko = { bindingProvider: { instance: {} }, expressionRewriting: { parseObjectLiteral: src => {
    // Deliberately small fixture parser, not production syntax parsing.
    const keys = ['scope', 'text', 'if', 'attr', 'value', 'foreach', 'html', 'css', 'click', 'blockLoader'];
    return keys.flatMap(key => { const prefix = key + ':'; const i = src.indexOf(prefix); return i < 0 ? [] : [{key, value: src.slice(i + prefix.length).trim()}]; });
  } } };
  vm.runInNewContext(bindingSource, { define: (_deps, factory) => factory(ko) }, {contextCodeGeneration:{strings:false,wasm:false}});
  return ko.bindingProvider.instance.parseBindingsString;
}
const parse = loadBindings();
const evalBinding = (key, expr, data = {}, ctx = {}, accessors = false) => parse(`${key}: ${expr}`, {$data:data, ...ctx}, null, {valueAccessors:accessors})[key];

test('scope and text accessors resolve known native forms and normalize whitespace', () => {
  assert.equal(evalBinding('scope', " 'customer' "), 'customer');
  assert.equal(evalBinding('if', ' customer ( ) . fullname ', {customer: () => ({fullname:'Ada'})}), 'Ada');
  assert.equal(evalBinding('text', "'literal \\'quoted\\''"), "literal 'quoted'");
  assert.equal(evalBinding('text', "new String('Welcome %1').replace('%1', customer().fullname)", {customer:()=>({fullname:'Lin'})}), 'Welcome Lin');
});
test('messages and context-sensitive bindings resolve through explicit accessors', () => {
  const message = {type:'error', text:'Nope'};
  const context = {$parent:{prepareMessageForHtml: value => `<p>${value}</p>`}, message, $t:s=>`T:${s}`};
  assert.deepEqual({...evalBinding('attr', "{class:'message-' + message.type + ' ' + message.type + ' message','data-ui-id':'message-' + message.type}", {}, context)}, {class:'message-error error message','data-ui-id':'message-error'});
  assert.equal(evalBinding('html', '$parent.prepareMessageForHtml(message.text)', {}, context), '<p>Nope</p>');
  assert.equal(evalBinding('attr', "{'data-label':$t('or')}", {}, context)['data-label'], 'T:or');
});
test('unsupported expressions fail closed and valueAccessors remain lazy', () => {
  assert.throws(() => evalBinding('text', 'window.alert(1)'), /Unsupported Luma listing binding/);
  assert.throws(() => evalBinding('html', 'arbitrary()'), /Unsupported Luma listing binding/);
  let calls = 0;
  const reader = evalBinding('value', 'qty', {get qty(){calls++; return 3;}}, {}, true);
  assert.equal(calls, 0); assert.equal(reader(), 3); assert.equal(calls, 1);
});
test('AJAX product payload fields and quantity/update controls are preserved', () => {
  const product = {product_url:'/p', product_name:'Thing', product_price:'$4', product_has_url:true, qty:2, item_id:8, product_sku:'sku'};
  assert.equal(evalBinding('text','product_name',product), 'Thing');
  assert.equal(evalBinding('value','qty',product), 2);
  assert.equal(evalBinding('if','product_has_url',product), true);
  assert.deepEqual({...evalBinding('attr', "{href: product_url, title: product_name}",product)}, {href:'/p',title:'Thing'});
  const attrs = evalBinding('attr',
    "{id:'cart-item-'+item_id+'-qty','data-cart-item':item_id,'data-item-qty':qty,'data-cart-item-id':product_sku}", product);
  assert.deepEqual({...attrs}, {id:'cart-item-8-qty','data-cart-item':8,'data-item-qty':2,'data-cart-item-id':'sku'});
});
test('loader template substitutes and escapes only the known image token', () => {
  let loader;
  vm.runInNewContext(read('web/js/loader-template.js'), {define: (_d,f)=>loader=f({escape:s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')})});
  assert.equal(loader('<img src="<%= loaderImageHref %>">', {loaderImageHref:'"><x>'}), '<img src="&quot;&gt;&lt;x&gt;">');
  assert.throws(() => loader('<%= other %>', {}), /Unsupported block loader template/);
});
test('RequireJS mapping exists only with the opt-in meta element', () => {
  const configSource = read('requirejs-config.js');
  function configFor(enabled) {
    let result;
    vm.runInNewContext(configSource, {document:{querySelector: selector => selector === 'meta[name="kramkit-luma-csp"][content="1"]' && enabled ? {} : null}, define:undefined, get config(){return result;}, set config(value){result=value;}});
    return result;
  }
  assert.deepEqual(JSON.parse(JSON.stringify(configFor(false))), {});
  const enabled = JSON.parse(JSON.stringify(configFor(true)));
  assert.equal(enabled.map['Magento_Ui/js/block-loader']['mage/template'], 'KramKit_LumaCsp/js/loader-template');
  assert.equal(enabled.map['*']['mage/utils/template'], 'KramKit_LumaCsp/js/template');
});
