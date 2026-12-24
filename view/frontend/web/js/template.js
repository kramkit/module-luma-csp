define(['mage/utils/strings'], function (strings) {
    'use strict';

    var interpolation = /\$\{([\s\S]+?)\}/g;
    var propertyPath = /^\$\.[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/;
    var blocked = new Set(['__proto__', 'prototype', 'constructor']);
    var maxPasses = 20;

    function ownValue(source, key) {
        if (source == null || blocked.has(key)) {
            return undefined;
        }
        var descriptor = Object.getOwnPropertyDescriptor(Object(source), key);
        return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
    }

    function isPlainObject(value) {
        if (!value || typeof value !== 'object') {
            return false;
        }

        var prototype = Object.getPrototypeOf(value);
        if (prototype === null) {
            return true;
        }

        if (Object.getPrototypeOf(prototype) !== null) {
            return false;
        }

        var descriptor = Object.getOwnPropertyDescriptor(prototype, 'constructor');
        var constructor = descriptor && descriptor.value;
        return typeof constructor === 'function' &&
            Function.prototype.toString.call(constructor) === Function.prototype.toString.call(Object);
    }

    function isContainer(value) {
        return Array.isArray(value) || isPlainObject(value);
    }

    function pathValue(context, path) {
        if (!propertyPath.test(path)) {
            return undefined;
        }

        var parts = path.slice(2).split('.');
        var value = context.root;
        if (context.object && parts[0] === '$data') {
            parts.shift();
            value = context.data;
        }
        return parts.reduce(ownValue, value);
    }

    function expressionValue(expression, context) {
        var code = expression.trim();
        var split = code.match(/^(\$\.[\w$.]+)\.split\(\s*(['"])\.\2\s*\)\[0\]$/);
        var upper = code.match(/^(\$\.[\w$.]+)\.toUpperCase\(\)$/);
        var arithmetic = code.match(/^(\$\.[\w$.]+)\s*([+-])\s*(\$\.[\w$.]+)$/);
        var value;

        if (split || upper) {
            value = pathValue(context, (split || upper)[1]);
            return typeof value === 'string' ? (split ? value.split('.')[0] : value.toUpperCase()) : '';
        }
        if (arithmetic) {
            var left = pathValue(context, arithmetic[1]);
            var right = pathValue(context, arithmetic[3]);
            return typeof left === 'number' && typeof right === 'number' ?
                (arithmetic[2] === '+' ? left + right : left - right) : '';
        }
        if (/^\$\.customScope\s*\?\s*\$\.customScope\s*\+\s*"\."\s*:\s*""$/.test(code)) {
            value = pathValue(context, '$.customScope');
            return typeof value === 'string' && value !== '' ? value + '.' : '';
        }
        return pathValue(context, code);
    }

    function isTemplate(value) {
        return typeof value === 'string' && value.includes('${') && !value.includes('${{');
    }

    function isDisabledJson(value) {
        if (value.includes('__disableTmpl')) {
            try {
                return isContainer(JSON.parse(value));
            } catch (error) {
                return false;
            }
        }
        return false;
    }

    function safeCast(value) {
        var result = strings.castString(value);
        var pending = isContainer(result) ? [result] : [];
        while (pending.length) {
            var item = pending.pop();
            var keys = Object.keys(item);
            if (keys.some(function (key) { return blocked.has(key); })) {
                return value;
            }
            keys.forEach(function (key) {
                if (isContainer(item[key])) {
                    pending.push(item[key]);
                }
            });
        }
        return result;
    }

    function render(value, context, castString, maxCycles) {
        var cycles = Math.min(maxCycles === undefined ? maxPasses : maxCycles, maxPasses);
        for (var i = 0; i < cycles && isTemplate(value) && !isDisabledJson(value); i++) {
            var next = value.replace(interpolation, function (match, expression) {
                var result = expressionValue(expression, context);
                return ['string', 'number', 'boolean', 'bigint'].includes(typeof result) ? String(result) : '';
            });
            if (next === value) {
                break;
            }
            value = next;
        }
        return castString ? safeCast(value) : value;
    }

    function write(target, key, value) {
        Object.defineProperty(target, key, {value: value, configurable: true, enumerable: true, writable: true});
    }

    function clone(value, copies) {
        if (!isContainer(value)) {
            return value;
        }
        if (copies.has(value)) {
            return copies.get(value);
        }
        var copy = Array.isArray(value) ? new Array(value.length) : {};
        copies.set(value, copy);

        Object.keys(value).forEach(function (key) {
            var descriptor = Object.getOwnPropertyDescriptor(value, key);
            if (!blocked.has(key) && Object.hasOwn(descriptor, 'value')) {
                write(copy, key, clone(descriptor.value, copies));
            }
        });
        return copy;
    }

    function renderProperties(target, context, castString, visited) {
        if (visited.has(target)) {
            return;
        }
        visited.add(target);

        var disabled = ownValue(target, '__disableTmpl');
        Object.keys(target).forEach(function (originalKey) {
            if (blocked.has(originalKey) || (target === context.root && originalKey === '$data')) {
                delete target[originalKey];
                return;
            }
            if (originalKey === '$data' || originalKey === '__disableTmpl') {
                return;
            }

            var key = originalKey;
            var value = ownValue(target, key);
            if (isTemplate(key)) {
                key = render(key, context);
                if (!key || blocked.has(key) || key === '$data' || key === '__disableTmpl' ||
                    (key !== originalKey && Object.hasOwn(target, key))) {
                    delete target[originalKey];
                    return;
                }
                if (key !== originalKey) {
                    delete target[originalKey];
                    write(target, key, value);
                }
            }

            if (isTemplate(value)) {
                var limit = ownValue(disabled, key);
                var cycles = disabled === true || limit === true ? 0 : typeof limit === 'number' ? limit : undefined;
                write(target, key, render(value, context, castString, cycles));
            } else if (isContainer(value)) {
                renderProperties(value, context, castString, visited);
            }
        });
    }

    return {
        template: function (template, data, castString, dontClone) {
            if (typeof template === 'string') {
                return render(template, {root: data}, castString);
            }
            if (!isContainer(template)) {
                return template;
            }

            var root = dontClone ? template : clone(template, new WeakMap());
            renderProperties(root, {root: root, data: data || {}, object: true}, castString, new WeakSet());
            return root;
        }
    };
});
