define([], function () {
    'use strict';

    var entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;'};

    // Validate the installed widget's markup before substituting its two escaped fields.
    function accepts(source, nested) {
        var span = /^<span class="([^"]+)"(?: data-price-type="([^"]+)")?(?: data-label="([^"]+)")?>(.*)<\/span>$/.exec(source);
        if (!span) {
            return false;
        }
        var [, style, type, label, content] = span;
        if (style === 'price') {
            return !type && !label && content === '<%- data.formatted %>';
        }
        if (nested) {
            return false;
        }
        var fee = style === 'weee' && type === 'weee' && label === '<%- data.label %>';
        var total = style === 'price-final price-final_price' && type === 'weeePrice' && !label;
        return (fee || total) && accepts(content, true);
    }

    function escapedField(data, key) {
        var field = data && Object.getOwnPropertyDescriptor(data, key);
        var value = field && field.value;
        return typeof value === 'string' || typeof value === 'number' ?
            String(value).replace(/[&<>"'`]/g, function (character) { return entities[character]; }) : '';
    }

    return function (source, context) {
        if (typeof source !== 'string' || source.length > 256 || !accepts(source, false)) {
            throw new Error('Unsupported Magento price template.');
        }

        function render(params) {
            var data = params && Object.getOwnPropertyDescriptor(params, 'data');
            return source.replace(/<%- data\.(formatted|label) %>/g, function (match, key) {
                return escapedField(data && data.value, key);
            });
        }

        return context === undefined ? render : render(context);
    };
});
