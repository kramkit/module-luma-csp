define([
    'text!ui/template/modal/modal-popup.html',
    'text!ui/template/modal/modal-slide.html',
    'text!ui/template/modal/modal-custom.html'
], function (popup, slide, custom) {
    'use strict';

    var sources = {popup: popup, slide: slide, custom: custom};
    var entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
    var fields = ['data.type', 'data.id', 'data.title', 'data.subTitle', 'data.modalClass',
        'data.responsiveClass', 'data.innerScrollClass', 'data.closeText', 'button.class', 'button.text'];
    var conditions = ['data.title', 'data.subTitle', 'data.title || data.subTitle',
        'data.responsive', 'data.innerScroll', 'data.buttons.length > 0'];

    function unsupported() {
        throw new Error('Unsupported Magento modal template.');
    }

    function escape(value) {
        return ['string', 'number'].includes(typeof value) ?
            String(value).replace(/[&<>"']/g, function (character) { return entities[character]; }) : '';
    }

    function normalize(expression) {
        return expression.trim().replace(/\s*\|\|\s*/g, ' || ').replace(/\s*>\s*/g, ' > ');
    }

    // Parse the small subset used by the stock modal templates without executing template code.
    function parse(source) {
        var root = [];
        var stack = [{kind: 'root', children: root}];
        var position = 0;
        var start, end, token, match, node, current, expression;

        while (position < source.length) {
            current = stack[stack.length - 1];
            start = source.indexOf('<%', position);
            if (start === -1) {
                if (source.slice(position).includes('%>')) { unsupported(); }
                current.children.push({kind: 'text', value: source.slice(position)});
                break;
            }
            if (source.slice(position, start).includes('%>')) { unsupported(); }
            current.children.push({kind: 'text', value: source.slice(position, start)});
            end = source.indexOf('%>', start + 2);
            if (end === -1) { unsupported(); }
            token = source.slice(start + 2, end).trim();
            if (token.includes('<%')) { unsupported(); }

            if (token[0] === '-' || token[0] === '=') {
                expression = token.slice(1).trim();
                if (!fields.includes(expression) ||
                    (expression.startsWith('button.') && !stack.some(function (entry) { return entry.kind === 'loop'; }))) {
                    unsupported();
                }
                current.children.push({kind: 'field', value: expression});
            } else if ((match = /^if\s*\(([^()]*)\)\s*\{\s*$/.exec(token))) {
                expression = normalize(match[1]);
                if (!conditions.includes(expression)) { unsupported(); }
                node = {kind: 'if', value: expression, children: []};
                current.children.push(node);
                stack.push(node);
            } else if (/^_\.each\s*\(\s*data\.buttons\s*,\s*function\s*\(\s*button\s*\)\s*\{\s*$/.test(token)) {
                if (stack.some(function (entry) { return entry.kind === 'loop'; })) { unsupported(); }
                node = {kind: 'loop', children: []};
                current.children.push(node);
                stack.push(node);
            } else if (token === '}' || /^\}\s*\)\s*;?$/.test(token)) {
                if ((token === '}' && current.kind !== 'if') ||
                    (token !== '}' && current.kind !== 'loop')) { unsupported(); }
                // A subtitle also creates a heading in Magento's templates. Label that dialog too.
                if (current.kind === 'if' && current.value === 'data.title' &&
                    current.children[0] && current.children[0].kind === 'text' &&
                    /^\s*aria-labelledby=/.test(current.children[0].value)) {
                    current.value = 'data.title || data.subTitle';
                }
                stack.pop();
            } else {
                unsupported();
            }
            position = end + 2;
        }
        if (stack.length !== 1) { unsupported(); }
        return root;
    }

    function render(nodes, data, button) {
        function condition(expression) {
            if (expression === 'data.title || data.subTitle') { return data.title || data.subTitle; }
            if (expression === 'data.buttons.length > 0') { return data.buttons.length > 0; }
            return data[expression.slice(5)];
        }

        return nodes.map(function (node) {
            if (node.kind === 'text') { return node.value; }
            if (node.kind === 'field') {
                return escape(node.value.startsWith('button.') ? button[node.value.slice(7)] : data[node.value.slice(5)]);
            }
            if (node.kind === 'if') { return condition(node.value) ? render(node.children, data, button) : ''; }
            return data.buttons.map(function (item) { return render(node.children, data, item); }).join('');
        }).join('');
    }

    return function (source, context) {
        var data = context && context.data;
        var type = data && data.type;

        if (typeof source !== 'string' || typeof type !== 'string' || !Object.hasOwn(sources, type) ||
            source !== sources[type] || !Array.isArray(data.buttons) ||
            !data.buttons.every(function (button) {
                return button && typeof button === 'object' && !Array.isArray(button);
            })) {
            unsupported();
        }
        return render(parse(source), data);
    };
});
