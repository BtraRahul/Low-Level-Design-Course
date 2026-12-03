#include <bits/stdc++.h> 
using namespace std;

class ICharacter {
    public:
    virtual void operation() = 0;
};

class ICharacterDecorator : public ICharacter {
    protected:
    ICharacter* character;
    
    public:
    // virtual void operation() override = 0;
    ICharacterDecorator(ICharacter* c) {
        this->character = c;
    }
};

// Concrete Components
class Character : public ICharacter {
    public:
    void operation() override {
        cout << "Character operation";
    }
};

// Concrete Decorators
class AbilityOneDecorator : public ICharacterDecorator {
    // ICharacter* character;

    public:
    AbilityOneDecorator(ICharacter* c): ICharacterDecorator(c) {}   
    void operation() override {
        character->operation();
        cout<<": this is ability one\n";
    }
};

class AbilityTwoDecorator : public ICharacterDecorator {
    // ICharacter* character;

    public:
    AbilityTwoDecorator(ICharacter* c): ICharacterDecorator(c) {}
    void operation() override {
        character->operation();
        cout<<": this is ability two\n";
    }
};
int main()
{
    ICharacter* character =  new AbilityOneDecorator(new Character());
    character->operation();

    //character here is decorated with ability one, now we can decorate it with ability two
    character = new AbilityTwoDecorator(character);
    character->operation();

    return 0;
}