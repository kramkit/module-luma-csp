/* Static accessors for Magento's Luma catalog. Never compile an expression supplied by the DOM. */
define(['knockoutjs/knockout'], function (ko) {
    'use strict';

    const accessors = new Map();
    function normalize(source) {
        return source.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\s+/g, part => part.trim());
    }
    function register(keys, expression, read) {
        for (const key of keys.split(' ')) {
            accessors.set(key + ':' + normalize(expression), read);
        }
    }

    for (const name of ['customer', 'messages', 'minicart_content', 'authenticationPopup', 'compareProducts', 'wishlist']) {
        register('scope', "'" + name + "'", () => name);
    }
    register('if ifnot', 'customer().fullname', d => d.customer().fullname);
    register('blockLoader', 'isLoading', d => d.isLoading);
    register('afterRender', 'purgeMessages', d => d.purgeMessages);
    register('afterRender', 'setModalElement', d => d.setModalElement);
    register('style', "{display: 'none'}", () => ({display: 'none'}));
    register('template', 'getTemplate()', d => d.getTemplate());
    register('if', 'cookieMessagesObservable() && cookieMessagesObservable().length > 0',
        d => d.cookieMessagesObservable() && d.cookieMessagesObservable().length > 0);
    register('foreach', "{data: cookieMessagesObservable(), as: 'message'}",
        d => ({data: d.cookieMessagesObservable(), as: 'message'}));
    register('foreach', "{data: messages().messages, as: 'message'}",
        d => ({data: d.messages().messages, as: 'message'}));
    register('attr', "{class:'message-' + message.type + ' ' + message.type + ' message','data-ui-id':'message-' + message.type}",
        (d, c) => ({class: 'message-' + c.message.type + ' ' + c.message.type + ' message', 'data-ui-id': 'message-' + c.message.type}));
    register('html', '$parent.prepareMessageForHtml(message.text)', (d, c) => c.$parent.prepareMessageForHtml(c.message.text));
    register('event', '{submit: login}', d => ({submit: d.login}));
    register('visible', 'isVisible()', d => d.isVisible());
    register('click', 'removeAll', d => d.removeAll);
    register('foreach', 'messageContainer.getErrorMessages()', d => d.messageContainer.getErrorMessages());
    register('foreach', 'messageContainer.getSuccessMessages()', d => d.messageContainer.getSuccessMessages());
    register('text', '$data', d => d);
    register('attr', "{'data-label':$t('or')}", (d, c) => ({'data-label': c.$t('or')}));
    register('attr', "{'data-hasrequired':$t('* Required Fields')}", (d, c) => ({'data-hasrequired': c.$t('* Required Fields')}));
    register('attr', '{autocomplete: autocomplete}', d => ({autocomplete: d.autocomplete}));
    for (const name of ['registerUrl', 'forgotPasswordUrl', 'shoppingCartUrl', 'product_url']) {
        register('attr', '{href:' + name + '}', d => ({href: d[name]}));
    }
    for (const name of ['remove_url', 'add_to_cart_params', 'delete_item_params']) {
        register('attr', "{'data-post':" + name + '}', d => ({'data-post': d[name]}));
    }
    register('if ifnot', 'compareProducts().count', d => d.compareProducts().count);
    register('css', "{'no-display':!compareProducts().count}", d => ({'no-display': !d.compareProducts().count}));
    register('css', "{'no-display':null}", () => ({'no-display': null}));
    register('attr', "{'href':compareProducts().listUrl}", d => ({href: d.compareProducts().listUrl}));
    register('text', 'compareProducts().countCaption', d => d.compareProducts().countCaption);
    register('foreach', 'compareProducts().items', d => d.compareProducts().items);
    register('text if ifnot', 'wishlist().counter', d => d.wishlist().counter);
    register('foreach', 'wishlist().items', d => d.wishlist().items);
    register('value', 'id', d => d.id);
    register('html', 'name', d => d.name);
    register('text', 'product_name', d => d.product_name);
    register('html', 'product_price', d => d.product_price);
    register('attr', '{href: product_url, title: product_name}', d => ({href: d.product_url, title: d.product_name}));
    register('template', '{name:$data.image.template, data:$data.image}', d => ({name: d.image.template, data: d.image}));
    for (const flag of ['product_is_saleable_and_visible', 'product_has_required_options', 'product_has_url',
        'is_visible_in_site_visibility', 'canApplyMsrp']) {
        register('if ifnot', flag, d => d[flag]);
    }

    for (const region of ['messages', 'before', 'additional-login-form-fields', 'subtotalContainer', 'extraInfo',
        'promotion', 'sign-in-popup', 'subtotal', 'subtotalAmount', 'priceSidebar', 'itemImage']) {
        register('foreach', "getRegion('" + region + "')", d => d.getRegion(region));
        register('foreach', "$parent.getRegion('" + region + "')", (d, c) => c.$parent.getRegion(region));
    }
    const count = d => d.getCartParam('summary_count');
    register('css', "{empty: !!getCartParam('summary_count') == false && !isLoading()}", d => ({empty: !count(d) && !d.isLoading()}));
    register('css', "{empty: !!getCartParam('summary_count') == false}", d => ({empty: !count(d)}));
    register('text if ifnot', "getCartParam('summary_count')", count);
    register('text', "getCartParam('summary_count').toLocaleString(window.LOCALE)", d => count(d).toLocaleString(window.LOCALE));
    register('if', "(getCartParam('summary_count') > 1)", d => count(d) > 1);
    register('if', "(getCartParam('summary_count') <= 1)", d => count(d) <= 1);
    register('if', "getCartParam('possible_onepage_checkout')", d => d.getCartParam('possible_onepage_checkout'));
    register('text if', "getCartParam('cart_empty_message')", d => d.getCartParam('cart_empty_message'));
    register('if', "regionHasElements('promotion')", d => d.regionHasElements('promotion'));
    register('if', 'maxItemsToDisplay < getCartLineItemsCount()', d => d.maxItemsToDisplay < d.getCartLineItemsCount());
    register('text', 'maxItemsToDisplay', d => d.maxItemsToDisplay);
    register('click', 'closeMinicart()', d => d.closeMinicart());
    register('html', "getCartParamUnsanitizedHtml('extra_actions')", d => d.getCartParamUnsanitizedHtml('extra_actions'));
    register('foreach', "{data:getCartItems(),as:'item'}", d => ({data: d.getCartItems(), as: 'item'}));
    register('foreach', '$parent.getRegion($parent.getItemRenderer(item.product_type))',
        (d, c) => c.$parent.getRegion(c.$parent.getItemRenderer(c.item.product_type)));
    register('template', '{name:getTemplate(),data:item,afterRender:function(){$parents[1].initSidebar()}}',
        (d, c) => ({name: d.getTemplate(), data: c.item, afterRender: () => c.$parents[1].initSidebar()}));
    for (const label of ['Items in Cart', 'Close', 'Proceed to Checkout']) {
        register('attr', "{title:$t('" + label + "')}", (d, c) => ({title: c.$t(label)}));
    }
    register('template', '{name:getTemplate(),data:item.product_image}', (d, c) => ({name: d.getTemplate(), data: c.item.product_image}));
    register('template', "{name:getTemplate(),data:item.product_price,as:'price'}",
        (d, c) => ({name: d.getTemplate(), data: c.item.product_price, as: 'price'}));
    register('html', '$parent.getProductNameUnsanitizedHtml(product_name)', (d, c) => c.$parent.getProductNameUnsanitizedHtml(d.product_name));
    register('if', 'options.length', d => d.options.length);
    register('foreach', "{data:options,as:'option'}", d => ({data: d.options, as: 'option'}));
    register('text', 'option.label', (d, c) => c.option.label);
    register('text', 'option.value', (d, c) => c.option.value);
    register('if', 'Array.isArray(option.value)', (d, c) => Array.isArray(c.option.value));
    for (const html of [true, false]) {
        register('if', "(!Array.isArray(option.value) && " + (html ? '' : '!') + "['file','html'].includes(option.option_type))",
            (d, c) => !Array.isArray(c.option.value) && ['file', 'html'].includes(c.option.option_type) === html);
    }
    register('html', "$parents[1].getOptionValueUnsanitizedHtml(option.value.join('<br>'))",
        (d, c) => c.$parents[1].getOptionValueUnsanitizedHtml(c.option.value.join('<br>')));
    register('html', '$parents[1].getOptionValueUnsanitizedHtml(option.value)',
        (d, c) => c.$parents[1].getOptionValueUnsanitizedHtml(c.option.value));
    register('attr', "{for:'cart-item-'+item_id+'-qty'}", d => ({for: 'cart-item-' + d.item_id + '-qty'}));
    register('attr', "{id:'cart-item-'+item_id+'-qty','data-cart-item':item_id,'data-item-qty':qty,'data-cart-item-id':product_sku}",
        d => ({id: 'cart-item-' + d.item_id + '-qty', 'data-cart-item': d.item_id, 'data-item-qty': d.qty, 'data-cart-item-id': d.product_sku}));
    register('value', 'qty', d => d.qty);
    register('attr', "{id:'update-cart-item-'+item_id,'data-cart-item':item_id,title:$t('Update')}",
        (d, c) => ({id: 'update-cart-item-' + d.item_id, 'data-cart-item': d.item_id, title: c.$t('Update')}));
    register('attr', "{href:configure_url,title:$t('Edit item')}", (d, c) => ({href: d.configure_url, title: c.$t('Edit item')}));
    register('attr', "{'data-cart-item':item_id,title:$t('Remove item')}", (d, c) => ({'data-cart-item': d.item_id, title: c.$t('Remove item')}));

    register('foreach', "{data:elems,as:'element'}", d => ({data: d.elems, as: 'element'}));
    register('if', 'hasTemplate()', d => d.hasTemplate());
    register('value', 'formId', d => d.formId);
    register('attr', "{'data-scope':dataScope}", d => ({'data-scope': d.dataScope}));
    register('if', '(isRequired() && getIsVisible())', d => d.isRequired() && d.getIsVisible());
    register('blockLoader', 'getIsLoading()', d => d.getIsLoading());
    register('attr', "{for:'captcha_'+formId}", d => ({for: 'captcha_' + d.formId}));
    register('value', 'captchaValue()', d => d.captchaValue());
    register('attr', "{id:'captcha_'+formId,'data-scope':dataScope}", d => ({id: 'captcha_' + d.formId, 'data-scope': d.dataScope}));
    register('attr', "{title:$t('Reload captcha')}", (d, c) => ({title: c.$t('Reload captcha')}));
    register('click', 'refresh', d => d.refresh);
    const challenge = 'Please type the letters and numbers below';
    register('attr', "{alt:$t('" + challenge + "'),title:$t('" + challenge + "'),height:imageHeight(),src:getImageSource(),}",
        (d, c) => ({alt: c.$t(challenge), title: c.$t(challenge), height: d.imageHeight(), src: d.getImageSource()}));

    register('foreach', 'elems', d => d.elems);
    register('if text', '$data.message', d => d.message);
    register('html', 'price', (d, c) => c.price);
    register('style', "{width:width/2+'px'}", d => ({width: d.width / 2 + 'px'}));
    register('style', "{'padding-bottom':height/width*100+'%'}", d => ({'padding-bottom': d.height / d.width * 100 + '%'}));
    register('style', "{width:'auto',height:'auto'}", () => ({width: 'auto', height: 'auto'}));
    register('style', "{width:width+'px',height:height+'px'}", d => ({width: d.width + 'px', height: d.height + 'px'}));
    register('attr', '{src:src,alt:alt}', d => ({src: d.src, alt: d.alt}));
    register('if', 'displaySubtotal()', d => d.displaySubtotal());
    register('if', 'display_cart_subtotal_excl_tax', d => d.display_cart_subtotal_excl_tax);
    register('if', '!display_cart_subtotal_excl_tax && display_cart_subtotal_incl_tax',
        d => !d.display_cart_subtotal_excl_tax && d.display_cart_subtotal_incl_tax);
    register('if', '!display_cart_subtotal_excl_tax && !display_cart_subtotal_incl_tax',
        d => !d.display_cart_subtotal_excl_tax && !d.display_cart_subtotal_incl_tax);
    register('html', 'cart().subtotal_excl_tax', d => d.cart().subtotal_excl_tax);
    register('html', 'cart().subtotal_incl_tax', d => d.cart().subtotal_incl_tax);
    register('html', 'cart().subtotal', d => d.cart().subtotal);
    for (const name of ['Incl. Tax', 'Excl. Tax']) {
        register('attr', "{'data-label':$t('" + name + "')}", (d, c) => ({'data-label': c.$t(name)}));
    }

    function resolve(key, source) {
        const read = accessors.get(key + ':' + normalize(source));
        if (read) return read;
        if (key === 'i18n' || key === 'text') {
            const literal = /^'((?:[^'\\]|\\['\\])*)'$/.exec(source);
            if (literal) return () => literal[1].replace(/\\(['\\])/g, '$1');
        }
        if (key === 'text') {
            const welcome = /^new String\('((?:[^'\\]|\\['\\])*)'\)\.\s*replace\('%1',\s*customer\(\)\.fullname\)$/.exec(source);
            if (welcome) return d => welcome[1].replace(/\\(['\\])/g, '$1').replace('%1', () => d.customer().fullname);
        }
        throw new Error('Unsupported Luma listing binding: ' + key + ': ' + source.slice(0, 140));
    }

    ko.bindingProvider.instance.parseBindingsString = function (source, context, node, options) {
        const result = {};
        for (const pair of ko.expressionRewriting.parseObjectLiteral(source)) {
            const read = resolve(pair.key, pair.value || '');
            const accessor = () => read(context.$data, context);
            result[pair.key] = options && options.valueAccessors ? accessor : accessor();
        }
        return result;
    };
    return ko;
});
