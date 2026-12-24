const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const magento = process.env.KRAMKIT_MAGENTO_ROOT || path.resolve(__dirname, '../../../../local.magento2');
const ui = path.join(magento, 'vendor/magento/module-ui/view/base/web');
const types = ['popup', 'slide', 'custom'];
const hasMagento = fs.existsSync(path.join(ui, 'js/modal/modal.js')) &&
    types.every((type) => fs.existsSync(path.join(ui, 'templates/modal/modal-' + type + '.html')));

// Small synthetic templates exercise the supported grammar without bundling Magento templates.
const synthetic = (type) => [
    '<section data-fixture="' + type + '" data-type="<%- data.type %>" class="<%- data.modalClass %>',
    '<% if(data.responsive){ %><%- data.responsiveClass %><% } %>',
    '<% if(data.innerScroll){ %><%- data.innerScrollClass %><% } %>">',
    '<% if(data.title){ %>label="<%- data.id %>"<% } %>',
    '<% if(data.title || data.subTitle){ %><% if(data.title){ %><%= data.title %><% } %>',
    '<% if(data.subTitle){ %><%= data.subTitle %><% } %><% } %>',
    '<%= data.closeText %>',
    '<% if(data.buttons.length > 0){ %><% _.each(data.buttons, function(button) { %>',
    '<i class="<%- button.class %>"><%= button.text %></i><% }); %><% } %></section>'
].join('');

const templateIds = Object.fromEntries(types.map((type) => [
    'text!ui/template/modal/modal-' + type + '.html',
    hasMagento ? fs.readFileSync(path.join(ui, 'templates/modal/modal-' + type + '.html'), 'utf8') : synthetic(type)
]));

function load(file, dependencies, globals = {}) {
    let result;
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
        ...globals,
        define(names, factory) { result = factory(...names.map((name) => dependencies[name])); }
    }, {filename: file, contextCodeGeneration: {strings: false}});
    return result;
}

const template = load(path.join(__dirname, '../view/frontend/web/js/modal-template.js'), templateIds);
const source = (type) => templateIds['text!ui/template/modal/modal-' + type + '.html'];
const compact = (html) => html.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();

test('renders stock popup, slide and custom shells with their native action placement', {skip: !hasMagento}, () => {
    for (const type of types) {
        const html = compact(template(source(type), {data: {
            id: 4, type, title: 'Heading', subTitle: 'Subtitle', modalClass: 'feature-dialog',
            closeText: 'Close', buttons: [{class: 'action-primary', text: 'OK'}],
            responsive: true, responsiveClass: 'responsive', innerScroll: true, innerScrollClass: '_inner-scroll'
        }}));
        assert.ok(html.includes('aria-labelledby="modal-title-4"'));
        assert.ok(html.includes('aria-describedby="modal-content-4"'));
        for (const hook of ['modal', 'title', 'subTitle', 'focusable-start', 'focusable-scope', 'focusable-end',
            'content', 'closeBtn', 'action']) {
            assert.ok(html.includes('data-role="' + hook + '"'), type + ' has the ' + hook + ' hook');
        }
        const classes = /class="(modal-[^"]*)"/.exec(html)[1].trim().split(/\s+/);
        assert.ok(classes.includes('modal-' + type));
        assert.ok(classes.includes('feature-dialog'));
        assert.equal(classes.includes('responsive'), type !== 'slide');
        assert.ok(classes.includes('_inner-scroll'));
        assert.match(html, /<button class="action-primary" type="button" data-role="action">\s*<span>\s*OK\s*<\/span>\s*<\/button>/);
        assert.equal(html.includes('modal-footer'), type !== 'slide');
        assert.equal(html.includes('page-actions-buttons'), type === 'slide');
        const bare = compact(template(source(type), {data: {type, buttons: []}}));
        assert.ok(!bare.includes('aria-labelledby='));
        assert.ok(!bare.includes('modal-footer'));
        assert.ok(!bare.includes('data-role="action"'));
        const subtitleOnly = compact(template(source(type), {data: {type, id: 5, subTitle: 'Subtitle', buttons: []}}));
        assert.ok(subtitleOnly.includes('aria-labelledby="modal-title-5"'));
        assert.ok(subtitleOnly.includes('data-role="title"'));
    }
});

test('escapes text and attributes once and does not substitute injected template tokens', () => {
    const sample = '"\'><img src=x>&<%= data.title %>';
    const escaped = '&quot;&#39;&gt;&lt;img src=x&gt;&amp;&lt;%= data.title %&gt;';
    for (const type of types) {
        const data = {
            id: sample, type, title: sample, subTitle: sample, modalClass: sample, closeText: sample,
            buttons: [{class: sample, text: sample}, {class: 'second', text: 'Other'}],
            responsive: true, responsiveClass: sample, innerScroll: true, innerScrollClass: sample
        };
        const html = template(source(type), {data});
        assert.ok(!html.includes('<img'));
        assert.ok(!html.includes(sample));
        assert.ok(html.split(escaped).length - 1 >= 8);
        assert.ok(html.includes('Other'));
    }
});

test('rejects unknown templates, malformed options and unsupported syntax even in inactive branches', () => {
    const data = {type: 'popup', buttons: []};
    for (const [input, context] of [
        ['#custom', {data}], ['<form><%= action %></form>', {data}], [source('slide'), {data}],
        [source('popup'), {data: {...data, buttons: {}}}], [source('popup'), {data: {...data, type: 'constructor'}}],
        [source('popup'), {data: {...data, buttons: [null]}}],
        [source('popup'), {data: {...data, buttons: [[]]}}], [source('popup'), undefined]
    ]) {
        assert.throws(() => template(input, context), /Unsupported Magento modal template/);
    }
    for (const bad of [
        '<% if(data.title){ %><%= globalThis.process %><% } %>',
        '<%= button.text %>', '<% arbitrary() %>', '<% if(data.title){ %>',
        '<% } %>', '<%= data.title', '%>', '<% if(data.constructor){ %>x<% } %>',
        '<% _.each(data.buttons, function(button) { %><% _.each(data.buttons, function(button) { %><% }); %><% }); %>'
    ]) {
        const isolated = load(path.join(__dirname, '../view/frontend/web/js/modal-template.js'), {
            'text!ui/template/modal/modal-popup.html': bad,
            'text!ui/template/modal/modal-slide.html': '', 'text!ui/template/modal/modal-custom.html': ''
        });
        assert.throws(() => isolated(bad, {data}), /Unsupported Magento modal template/);
    }
});

test('renders synthetic supported conditions, fields and button loops', () => {
    const fixture = synthetic('popup');
    const isolated = load(path.join(__dirname, '../view/frontend/web/js/modal-template.js'), {
        'text!ui/template/modal/modal-popup.html': fixture,
        'text!ui/template/modal/modal-slide.html': '', 'text!ui/template/modal/modal-custom.html': ''
    });
    const html = isolated(fixture, {data: {type: 'popup', id: 2, title: 'Title', subTitle: 'Sub',
        responsive: true, responsiveClass: 'responsive', innerScroll: true, innerScrollClass: 'scroll',
        closeText: 'Close', buttons: [{class: 'one', text: 'First'}, {class: 'two', text: 'Second'}]}});
    for (const text of ['popup', 'responsive', 'scroll', 'label="2"', 'Title', 'Sub', 'Close',
        '<i class="one">First</i>', '<i class="two">Second</i>']) {
        assert.ok(html.includes(text));
    }
    const bare = isolated(fixture, {data: {type: 'popup', buttons: []}});
    assert.ok(!bare.includes('<i '));
});

test('native Magento modal creates minicart confirm and wishlist alert action buttons', {skip: !hasMagento}, () => {
    const registrations = {};
    let html;
    let message;
    let messageWidget;
    const rendered = new Map();
    function jquery(item) {
        if (item === '<div></div>') {
            return {html(content) {
                message = content;
                return {
                    confirm() { messageWidget = 'confirm'; },
                    alert() { messageWidget = 'alert'; }
                };
            }};
        }
        if (rendered.has(item)) {
            return {
                addClass() {},
                attr() {},
                on(event, handler) { rendered.get(item)[event] = handler; }
            };
        }
        return {appendTo() { html = item; }};
    }
    jquery.mage = {__: (value) => value};
    jquery.widget = (name, parent, properties = parent) => {
        const kind = name.split('.')[1];
        registrations[kind] = properties;
        jquery.mage[kind] = properties;
    };
    const underscore = {
        each(values, callback, context) { values.forEach(callback, context); },
        bind(callback, context) { return callback.bind(context); }
    };
    const deps = {'jquery': jquery, 'underscore': underscore, 'mage/template': template, 'mage/translate': (key) => key};
    load(path.join(ui, 'js/modal/modal.js'), {...deps, ...templateIds}, {document: {createElement: () => ({style: {}})}});
    const confirm = load(path.join(ui, 'js/modal/confirm.js'), deps);
    const alert = load(path.join(ui, 'js/modal/alert.js'), deps);

    for (const [kind, invoke, text, accepts] of [
        ['confirm', confirm, 'Are you sure you would like to remove this item from the shopping cart?', [false, true]],
        ['alert', alert, 'Please select one or more products.', [true]]
    ]) {
        invoke({content: text});
        assert.equal(message, text);
        assert.equal(messageWidget, kind);
        const options = {...registrations.modal.options, ...registrations[kind].options, id: 12};
        const actions = options.buttons.map(() => ({}));
        actions.forEach((action) => rendered.set(action, {}));
        const accepted = [];
        const instance = {
            options,
            modalWrapper: {find: () => ({last() {}})},
            element: {appendTo() {}, is: () => false},
            _getElem: (selector) => selector === options.modalAction ? actions : {},
            closeModal(event, result) { accepted.push(kind === 'alert' ? event : Boolean(result)); }
        };
        registrations.modal._renderModal.call(instance);
        registrations.modal._createButtons.call(instance);
        assert.equal((html.match(/data-role="action"/g) || []).length, options.buttons.length);
        assert.match(compact(html), /class="modal-popup\s+confirm\s*"/);
        for (const action of actions) {
            rendered.get(action).click({});
        }
        assert.deepEqual(accepted, accepts);
    }
});
