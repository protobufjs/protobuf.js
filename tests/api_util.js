var tape = require("tape");

var protobuf = require("..");

var util = protobuf.util;

tape.test("util", function(test) {

    test.test(test.name + " - merge", function(test) {
        var o = {};
        util.merge(o, {});
        test.same(o, {}, "should do nothing if both objects are empty");
        util.merge(o, { a: 1 });
        test.same(o, { a: 1 }, "should merge non-existing keys");
        util.merge(o, { a: 2 });
        test.same(o, { a: 2 }, "should merge existing keys");
        util.merge(o, { a: 3 }, true);
        test.same(o, { a: 2 }, "should not merge existing keys");
        util.merge(o, { b: 1 }, { c: 2 });
        test.same(o, { a: 2, b: 1, c: 2 }, "should merge multiple sources");
        util.merge(o, { c: 3 }, { d: 4 }, true);
        test.same(o, { a: 2, b: 1, c: 2, d: 4 }, "should merge multiple sources without overwriting existing keys");
        util.merge(o, JSON.parse("{\"__proto__\":{\"marker\":true},\"prototype\":{\"marker\":true},\"constructor\":{\"marker\":true}}"));
        test.equal(Object.getPrototypeOf(o), Object.prototype, "should keep the target object shape");
        test.notOk(Object.prototype.hasOwnProperty.call(o, "__proto__"), "should skip reserved key __proto__");
        test.notOk(Object.prototype.hasOwnProperty.call(o, "prototype"), "should skip reserved key prototype");
        test.notOk(Object.prototype.hasOwnProperty.call(o, "constructor"), "should skip reserved key constructor");
        test.equal(o.marker, undefined, "should not expose skipped values");
        var guarded = {};
        var accessed = false;
        Object.defineProperty(guarded, "constructor", {
            get: function() {
                accessed = true;
            }
        });
        util.merge(guarded, { constructor: 1, safe: 2 });
        test.notOk(accessed, "should skip reserved keys before checking target values");
        test.equal(guarded.safe, 2, "should still merge regular keys");
        util.merge(guarded, { toString: "custom" }, true);
        test.equal(guarded.toString, "custom", "should not treat inherited keys as set when merging without overwriting");
        test.end();
    });

    test.test(test.name + " - lcFirst", function(test) {
        test.equal(util.lcFirst("ABC"), "aBC", "should convert the first character to lower case");
        test.end();
    });

    test.test(test.name + " - ucFirst", function(test) {
        test.equal(util.ucFirst("abc"), "Abc", "should convert the first character to upper case");
        test.end();
    });

    test.test(test.name + " - isSet", function(test) {
        // note that encoders don't check for default values either
        var neverPresent = [
            [],
            {},
            undefined,
            null
        ];
        neverPresent.forEach(function(value) {
            var proto = {};
            var instance = Object.create(proto);
            proto.p = value;
            instance.i = value;
            test.notOk(util.isSet(proto, "p"), "should return that " + JSON.stringify(value) + " on the prototype is not present");
            test.notOk(util.isSet(instance, "i"), "should return that " + JSON.stringify(value) + " on the instance is not present");
        });
        var cases = {
            "arrays": [ [], [0] ],
            "objects": [ {}, {a:1} ],
            "strings": [ undefined, "" ],
            "numbers": [ undefined, 0 ],
            "booleans": [ undefined, false ]
        };
        Object.keys(cases).forEach(function(name) {
            var empty = cases[name][0],
                value = cases[name][1];
            var proto = {};
            var instance = Object.create(proto);
            proto.pe = instance.ie = empty;
            proto.p = instance.i = value;
            if (empty !== undefined) { // not present anyway
                test.notOk(util.isSet(instance, "pe"), "should return that empty " + name + " on the prototype are not present");
                test.notOk(util.isSet(instance, "ie"), "should return that empty " + name + " on the instance are not present");
            }
            test.notOk(util.isSet(instance, "p"), "should return that " + name + " on the prototype are not present");
            test.ok(util.isSet(instance, "i"), "should return that " + name + " on the instance ARE present");
        });
        var nullProto = Object.create(null);
        nullProto.present = 1;
        test.ok(util.isSet(nullProto, "present"), "should support null-prototype objects");

         test.end();
    });

    test.test(test.name + " - setProperty", function(test) {
        var o = {};

        test.throws(function() {
            util.setProperty(5, 'prop1', 5);
        }, TypeError, "dst must be an object");

        test.throws(function () {
            util.setProperty(o, '', 5);
        }, TypeError, "path must be specified");

        util.setProperty(o, 'prop1', 5);
        test.same(o, {prop1: 5}, "should set single property value");

        util.setProperty(o, 'prop1', 6);
        test.same(o, {prop1: [5, 6]}, "should convert to array if same property is set");

        util.setProperty(o, 'prop.subprop', { subsub: 5});
        test.same(o, {prop1: [5, 6], prop: {subprop: {subsub: 5}}}, "should handle nested properties properly");

        util.setProperty(o, 'prop.subprop.subsub', 6);
        test.same(o, {prop1: [5, 6], prop: {subprop: {subsub: [5, 6]}}}, "should convert to array nested property");

        util.setProperty(o, 'prop.subprop', { subsub2: 7});
        test.same(o, {prop1: [5, 6], prop: {subprop: [{subsub: [5,6]}, {subsub2: 7}]}}, "should convert nested properties to array");

        var recursionLimit = util.recursionLimit;
        util.recursionLimit = 3;
        try {
            test.doesNotThrow(function() {
                util.setProperty({}, 'a.b.c', 1);
            }, "should set property paths up to the recursion limit");
            test.throws(function() {
                util.setProperty({}, 'a.b.c.d', 1);
            }, /max depth exceeded/, "should reject excessively nested property paths");
        } finally {
            util.recursionLimit = recursionLimit;
        }

        util.setProperty({}, "__proto__.test", "value");
        test.is({}.test, undefined);

        util.setProperty({}, "prototype.test", "value");
        test.is({}.test, undefined);

        util.setProperty({}, "constructor.prototype.test", "value");
        test.is({}.test, undefined);

        var objectKeys = Object.keys;
        try {
            util.setProperty({}, "constructor.keys", "value");
            test.equal(Object.keys, objectKeys, "should not overwrite Object constructor properties");
        } finally {
            Object.keys = objectKeys;
        }

        test.end();
    });

    test.test(test.name + " - safeProp", function(test) {
        test.equal(util.safeProp("validName"), ".validName", "should use dot notation for simple names");
        test.equal(util.safeProp("$field"), ".$field", "should use dot notation for names starting with $");
        test.equal(util.safeProp("_field"), "._field", "should use dot notation for names starting with _");
        test.equal(util.safeProp("1field"), "[\"1field\"]", "should use bracket notation for names starting with a digit");
        test.equal(util.safeProp("bad\nfield").indexOf("\n"), -1, "should escape line feeds");
        test.equal(util.safeProp("bad\rfield").indexOf("\r"), -1, "should escape carriage returns");
        test.equal(util.safeProp("bad\u0000field").indexOf("\u0000"), -1, "should escape null bytes");

        var root = protobuf.Root.fromJSON({
            nested: {
                Message: {
                    fields: {
                        "bad\nfield": { type: "string", id: 1 }
                    }
                }
            }
        });
        var Message = root.lookupType("Message");
        var msg = Message.create({ "bad\nfield": "ok" });
        test.same(Message.toObject(msg), { "bad\nfield": "ok" }, "should generate usable accessors");

        test.end();
    });

    test.test(test.name + " - safeProp with digit-leading names", function(test) {
        var root = protobuf.Root.fromJSON({
            nested: {
                Message: {
                    oneofs: {
                        "1choice": { oneof: ["a"] }
                    },
                    fields: {
                        "1field": { type: "int32", id: 1 },
                        a: { type: "int32", id: 2, oneof: "1choice" }
                    }
                }
            }
        });
        var Message = root.lookupType("Message");
        var object = { "1field": 5, a: 7 };

        test.doesNotThrow(function() {
            Message.verify(object);

            var decoded = Message.decode(Message.encode(object).finish());
            test.same(Message.toObject(decoded), object, "should encode and decode digit-leading names");

            Message.fromObject(object);
        }, "should verify and convert digit-leading names");

        test.end();
    });

    test.test(test.name + " - type lookups", function(test) {
        test.equal(Object.getPrototypeOf(protobuf.types.basic), null, "should not inherit basic type lookups");
        test.equal(Object.getPrototypeOf(protobuf.types.defaults), null, "should not inherit default value lookups");
        test.equal(Object.getPrototypeOf(protobuf.types.long), null, "should not inherit long type lookups");
        test.equal(Object.getPrototypeOf(protobuf.types.mapKey), null, "should not inherit map key lookups");
        test.equal(Object.getPrototypeOf(protobuf.types.packed), null, "should not inherit packed type lookups");

        Object.prototype.notAType = 0;
        try {
            test.throws(function() {
                protobuf.Root.fromJSON({
                    nested: {
                        Message: {
                            fields: {
                                value: { type: "notAType", id: 1 }
                            }
                        }
                    }
                });
            }, /no such Type or Enum/, "should ignore inherited type lookup keys");
        } finally {
            delete Object.prototype.notAType;
        }

        test.end();
    });

    test.test(test.name + " - key2Re", function(test) {
        [ "true", "false", "0", "1" ].forEach(function(k) {
            test.ok(util.key2Re.test(k), "should accept canonical bool key " + JSON.stringify(k));
        });
        [
            "TRUE", "FALSE", "True",
            "yes", "no",
            "trueblue", "true-yes", "blah-false-blah",
            "x100x", "abc1", "100", "0x0", "01",
            "true ", " true", "", "truefalse"
        ].forEach(function(k) {
            test.notOk(util.key2Re.test(k), "should reject non-canonical bool key " + JSON.stringify(k));
        });
        test.end();
    });

    test.end();
});
