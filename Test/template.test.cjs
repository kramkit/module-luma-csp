const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const magento = process.env.KRAMKIT_MAGENTO_ROOT || path.resolve(__dirname, '../../../../local.magento2');
const stringsPath = path.join(magento, 'lib/web/mage/utils/strings.js');
const hasMagento = fs.existsSync(stringsPath);

function load(file, dependencies, options = {}) {
    let result;
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
        define(names, factory) {
            result = factory(...names.map((name) => dependencies[name]));
        }
    }, {filename: file, ...options});
    return result;
}

const strings = hasMagento ? load(stringsPath, {}) : {
    castString(value) {
        if (String(Number(value)) === value) {
            return Number(value);
        }
        if (!/^(?:true|false|null|\[|\{)/.test(value)) {
            return value;
        }
        try {
            return JSON.parse(value);
        } catch (error) {
            return value;
        }
    }
};
const {template} = load(path.join(__dirname, '../view/frontend/web/js/template.js'), {
    'mage/utils/strings': strings
}, {contextCodeGeneration: {strings: false}});

const plain = (value) => JSON.parse(JSON.stringify(value));

test('interpolates own data using the supported expressions with string compilation disabled', () => {
    const view = {name: 'Ada', nested: {value: 'value'}, x1: 2, x2: 5};
    assert.equal(template('Hello ${ $.name }', view), 'Hello Ada');
    assert.equal(template('${ $.name.toUpperCase() }', view), 'ADA');
    assert.equal(template('${ $.x2 - $.x1 }/${ $.x2 + $.x1 }', view), '3/7');
    assert.equal(template('${ $.nested.value }/${ $.missing }', view), 'value/');
    assert.equal(template('${{ not interpolation }}', view), '${{ not interpolation }}');
});

test('nested values and generated keys use root configuration and explicit external data', () => {
    const input = {
        name: 'root',
        parent: '${ $.name }',
        links: {
            name: 'local',
            '${ $.parent }:${ $.$data.name }': '${ $.name }',
            external: '${ $.$data.settings.label }',
            missing: '${ $.onlyExternal }'
        }
    };
    const data = {name: 'external', settings: {label: 'selected'}, onlyExternal: 'skip'};
    const rendered = template(input, data);
    assert.deepEqual(plain(rendered), {
        name: 'root',
        parent: 'root',
        links: {name: 'local', 'root:external': 'root', external: 'selected', missing: ''}
    });
    assert.equal(input.links.external, '${ $.$data.settings.label }');
    assert.equal(Object.hasOwn(rendered, '$data'), false);
});

test('preserves Magento string casting and local disable controls across nested clones', () => {
    const input = {
        name: 'Ada',
        next: '${ $.name }',
        deferred: '${ $.next }',
        nested: {enabled: '${ $.$data.enabled }', count: '${ $.$data.count }', own: '${ $.name }'},
        off: {
            __disableTmpl: true, value: '${ $.name }',
            nested: {value: '${ $.name }'}
        },
        disabledJson: '{"__disableTmpl":true,"content":"${ $.name }"}',
        refs: ['${ $.name }', {value: '${ $.name }'}],
        __disableTmpl: {next: true, deferred: 1}
    };
    const rendered = template(input, {enabled: false, count: 2}, true);
    assert.equal(rendered.next, '${ $.name }');
    assert.equal(rendered.deferred, '${ $.name }');
    assert.deepEqual(plain(rendered.nested), {enabled: false, count: 2, own: 'Ada'});
    assert.equal(rendered.off.value, '${ $.name }');
    assert.equal(rendered.off.nested.value, 'Ada');
    assert.deepEqual(plain(rendered.disabledJson), {__disableTmpl: true, content: '${ $.name }'});
    assert.deepEqual(plain(rendered.refs), ['Ada', {value: 'Ada'}]);
    for (const key of ['nested', 'off', 'refs', '__disableTmpl']) {
        assert.notEqual(rendered[key], input[key]);
    }
    assert.equal(input.off.nested.value, '${ $.name }');
    assert.equal(template('false', {}, true), false);
    assert.equal(template('2.5', {}, true), 2.5);
    assert.equal(template('2.50', {}, true), '2.50');
    assert.equal(template('${ $.value }', {value: false}), 'false');
});

test('in-place rendering retains nested references and treats non-plain objects as opaque', () => {
    class Component {
        constructor() {
            this.label = '${ $.name }';
        }
    }
    const component = new Component();
    const date = new Date(0);
    const nested = [{label: '${ $.name }'}];
    const input = {name: 'Ada', component, date, nested};
    const cloned = template(input);
    assert.equal(cloned.component, component);
    assert.equal(cloned.date, date);
    assert.notEqual(cloned.nested, nested);
    assert.equal(template(input, {}, false, true), input);
    assert.equal(input.nested, nested);
    assert.equal(input.nested[0].label, 'Ada');
    assert.equal(input.component, component);
    assert.equal(component.label, '${ $.name }');
    assert.equal(template(date), date);
    assert.equal(template(null), null);
    assert.equal(template(3), 3);
});

test('omits unsafe keys and rejects accessors, methods, inherited data, and unsafe casts', () => {
    let calls = 0;
    const custom = Object.create({inherited: 'unsafe'});
    Object.defineProperty(custom, 'getter', {get() { calls++; return 'unsafe'; }});
    custom.method = () => { calls++; return 'unsafe'; };
    custom.coercion = {toString() { calls++; return 'unsafe'; }};
    assert.equal(template('${ $.inherited }/${ $.getter }/${ $.method() }/${ $.coercion }', custom), '///');
    assert.equal(template('${ $.constructor }/${ $.coercion.__proto__ }/${ globalThis }', custom), '//');

    const input = JSON.parse('{"__proto__":{"unsafe":1},"prototype":"unsafe","constructor":"unsafe"}');
    input.value = 'constructor';
    input['${ $.value }'] = 'unsafe';
    input['${ $.name }'] = 'replacement';
    input.name = 'literal';
    input.literal = 'preserved';
    input['${ $.missing() }'] = 'ignored';
    Object.defineProperty(input, 'getter', {enumerable: true, get() { calls++; return 'unsafe'; }});
    assert.deepEqual(plain(template(input)), {value: 'constructor', name: 'literal', literal: 'preserved'});
    const unsafeJson = '{"view":{"__proto__":{"unsafe":1}}}';
    assert.equal(template(unsafeJson, {}, true), unsafeJson);
    assert.equal(calls, 0);
});

test('renders defaults and computed links from native Magento frontend modules', {skip: !hasMagento}, () => {
    const vendor = (file) => path.join(magento, 'vendor/magento/', file);
    const component = {extend: (properties) => properties};
    const ui = load(vendor('module-ui/view/base/web/js/lib/core/element/element.js'), {
        underscore: {extend: Object.assign}, uiEvents: {}, './links': {}, uiClass: component
    });
    const form = load(vendor('module-ui/view/base/web/js/form/element/abstract.js'), {uiElement: component});
    const layout = {
        ...ui.defaults, ...form.defaults,
        name: 'checkout.steps.shipping-step.shippingAddress',
        provider: 'checkoutProvider', customScope: 'shippingAddress.custom_attributes', dataScope: 'shippingAddress.city'
    };
    const config = template(layout, {name: 'external'});
    assert.equal(config.ns, 'checkout');
    assert.equal(config.storageConfig.path, 'localStorage:checkout.steps.shipping-step.shippingAddress');
    assert.equal(config.modules.storage, 'localStorage');
    assert.equal(config.switcherConfig.target, layout.name);
    assert.equal(config.links.value, 'checkoutProvider:shippingAddress.city');
    assert.equal(config.listens['checkoutProvider:shippingAddress.custom_attributes.data.validate'], 'validate');
    layout.customScope = '';
    assert.equal(template(layout).listens['checkoutProvider:data.validate'], 'validate');

    let child;
    const list = load(vendor('module-checkout/view/frontend/web/js/view/shipping-address/list.js'), {
        ko: {observable: (value) => () => value},
        mageUtils: {template, extend: Object.assign},
        uiComponent: component,
        uiLayout: ([configuration]) => { child = configuration; },
        'Magento_Customer/js/model/address-list': () => []
    });
    list.createRendererComponent.call({
        name: layout.name, rendererComponents: [], rendererTemplates: []
    }, {getType: () => 'customer-address'}, 0);
    assert.equal(child.name, '0');
    assert.equal(child.parent, layout.name);
    assert.equal(child.provider, 'checkoutProvider');
});
