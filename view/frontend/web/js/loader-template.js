define(['underscore'], function (_) {
    'use strict';

    // This RequireJS map is private to Magento_Ui/js/block-loader.
    return function (source, data) {
        const html = source.replace(/<%=\s*loaderImageHref\s*%>/g, () => _.escape(data.loaderImageHref));
        if (html.includes('<%')) throw new Error('Unsupported block loader template');
        return html;
    };
});
