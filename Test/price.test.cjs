const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const magento = process.env.KRAMKIT_MAGENTO_ROOT || path.resolve(__dirname, '../../../../local.magento2');
const catalog = path.join(magento, 'vendor/magento/module-catalog/view/base/web/js');
const weee = path.join(magento, 'vendor/magento/module-weee/view/frontend/web/js/price-box-mixin.js');
const frontend = path.join(__dirname, '../view/frontend');
const catalogWidget = path.join(catalog, 'price-box.js');
const stock = fs.existsSync(catalogWidget)
    ? fs.readFileSync(catalogWidget, 'utf8').match(/priceTemplate:\s*'([^']+)'/)[1]
    : ['<span class="price">', '<%- data.formatted %>', '</span>'].join('');

function load(file, dependencies = {}, globals = {}) {
    let result;
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
        ...globals,
        define(names, factory) {
            if (typeof names === 'function') result = names();
            else result = factory(...names.map((name) => dependencies[name]));
        }
    }, {filename: file, contextCodeGeneration: {strings: false}});
    return result;
}

const template = load(path.join(frontend, 'web/js/price-template.js'));

test('renders only registered price shells and escapes their data', () => {
    assert.equal(template(stock)({data: {formatted: '$15.00'}}), '<span class="price">$15.00</span>');
    assert.equal(template(stock, {data: {formatted: '<svg>&"\''}}),
        '<span class="price">&lt;svg&gt;&amp;&quot;&#39;</span>');
    assert.equal(template(stock, {data: {get formatted() { assert.fail('unexpected getter'); }}}),
        '<span class="price"></span>');
    assert.throws(() => template('<span class="price"><%= data.formatted %></span>'), /Unsupported Magento price/);
    assert.throws(() => template(stock + '<script></script>'), /Unsupported Magento price/);
    assert.throws(() => template('#price-template'), /Unsupported Magento price/);
    for (const invalid of [
        stock.replace('price', 'price" onclick="run()'),
        stock.replace('formatted', 'label'),
        stock.replace('price', 'weee'),
        stock.replace('price', 'price" data-price-type="weeePrice'),
        stock.replace('<%- data.formatted %>', stock),
        stock + '\n', null, {toString() { return stock; }}
    ]) {
        assert.throws(() => template(invalid), /Unsupported Magento price/);
    }
});

test('RequireJS gates the two price maps and preserves other template consumers', () => {
    const file = path.join(frontend, 'requirejs-config.js');
    const settings = fs.readFileSync(file, 'utf8');
    const config = (enabled) => {
        const context = {document: {querySelector: () => enabled ? {} : null}};
        vm.runInNewContext(settings, context);
        return context.config;
    };
    const enabled = config(true).map;
    const key = 'mage/template';
    assert.equal(enabled['Magento_Catalog/js/price-box'][key], 'KramKit_LumaCsp/js/price-template');
    assert.equal(enabled['Magento_Weee/js/price-box-mixin'][key], 'KramKit_LumaCsp/js/price-template');
    assert.equal(enabled['Magento_Ui/js/modal/modal'][key], 'KramKit_LumaCsp/js/modal-template');
    assert.equal(enabled['Magento_Ui/js/block-loader'][key], 'KramKit_LumaCsp/js/loader-template');
    assert.equal(enabled['*'][key], undefined);
    assert.equal(config(false).map, undefined);
});

test('native Catalog redraw and WEEE breakdown render without dynamic compilation', {
    skip: !fs.existsSync(path.join(catalog, 'price-box.js')) || !fs.existsSync(weee)
}, () => {
    const prices = [];
    let breakdown;
    let base;
    const container = {
        find() { return {remove() {}}; },
        append(markup) { breakdown = markup; }
    };
    const element = {
        find() { return {parent: () => container, html(markup) { base = markup; }}; }
    };
    const jquery = (selector) => ({html(markup) { prices.push([selector, markup]); }});
    jquery.mage = {};
    jquery.widget = (name, parent, child = parent) => { jquery.mage.priceBox = child; };
    const underscore = {
        each(object, callback, context) {
            Object.entries(object).forEach(([key, value]) => callback.call(context, value, key));
        },
        reduce: (object, callback, initial) => Object.values(object).reduce(callback, initial),
        extend: Object.assign
    };
    const deps = {jquery, underscore, 'mage/template': template};
    deps['Magento_Catalog/js/price-utils'] = load(path.join(catalog, 'price-utils.js'), deps, {
        window: {LOCALE: 'en-US'}
    });
    const native = load(path.join(catalog, 'price-box.js'), deps);
    const mixed = load(weee, deps)(native);
    const instance = {
        element,
        options: {
            ...native.options, ...mixed.options,
            priceConfig: {priceFormat: {pattern: '$%s', requiredPrecision: 2, decimalSymbol: '.'}}
        },
        cache: {displayPrices: {finalPrice: {amount: 10, adjustments: {tax: 2.5}}}},
        _addWeeeBreakdown: mixed._addWeeeBreakdown,
        _getSelectedProductId: () => 21,
        _getWeeeData: () => ({
            formattedWithoutWeee: '$12.50',
            formattedWithWeee: '$14.50',
            weeeAttributes: [{name: 'Recycling "fee" <tax>', formatted: '$2.00'}]
        })
    };

    native.reloadPrice.call(instance);
    mixed.reloadPrice.call(instance);
    assert.deepEqual(prices, Array(2).fill(['[data-price-type="finalPrice"]', '<span class="price">$12.50</span>']));
    assert.equal(base, '<span class="price">$12.50</span>');
    assert.ok(breakdown.includes('data-label="Recycling &quot;fee&quot; &lt;tax&gt;"'));
    assert.ok(breakdown.includes('<span class="price">$2.00</span>'));
    assert.ok(breakdown.includes('data-price-type="weeePrice"><span class="price">$14.50</span>'));
});
